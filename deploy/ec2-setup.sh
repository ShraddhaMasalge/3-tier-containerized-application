#!/usr/bin/env bash
# PDF Studio native Ubuntu deployment. Run from the repository root:
# sudo bash deploy/ec2-setup.sh
set -Eeuo pipefail

APP_DIR="/opt/pdf-studio"
SERVICE_USER="pdfstudio"
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LOG_FILE="/var/log/pdf-studio-deploy.log"

exec > >(tee -a "$LOG_FILE") 2>&1
trap 'echo "ERROR: deployment failed at line $LINENO. See $LOG_FILE and journalctl -u pdf-studio."' ERR

if [[ $EUID -ne 0 ]]; then
  echo "Run with sudo: sudo bash deploy/ec2-setup.sh"
  exit 1
fi

if [[ ! -f "$REPO_DIR/requirements.txt" || ! -f "$REPO_DIR/app/main.py" ]]; then
  echo "Run this script from the extracted project directory."
  exit 1
fi

. /etc/os-release
if [[ "${ID:-}" != "ubuntu" ]]; then
  echo "This deployment script requires Ubuntu. Detected: ${PRETTY_NAME:-unknown}"
  exit 1
fi

echo "Detected OS: ${PRETTY_NAME:-Ubuntu}"
echo "Checking disk space before installing LibreOffice and Python dependencies..."
AVAILABLE_KB="$(df -Pk / | awk 'NR==2 {print $4}')"
AVAILABLE_GB=$((AVAILABLE_KB / 1024 / 1024))
if (( AVAILABLE_GB < 9 )); then
  echo "Only ${AVAILABLE_GB} GB free. At least 9 GB free is required."
  echo "Expand the EC2 root EBS volume to 20 GB or larger, grow the partition/filesystem, then rerun."
  exit 1
fi

echo "Installing OS dependencies..."
apt-get update
DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
  ca-certificates curl rsync \
  libreoffice-writer libreoffice-calc libreoffice-impress \
  qpdf poppler-utils \
  libgl1 libglib2.0-0 \
  fonts-dejavu-core fonts-liberation fonts-noto-core \
  nginx

# A small swap file helps avoid OOM during LibreOffice/PDF conversion on t3.small.
if ! swapon --show=NAME --noheadings | grep -q .; then
  echo "Creating 2 GB swap file..."
  if ! fallocate -l 2G /swapfile; then
    dd if=/dev/zero of=/swapfile bs=1M count=2048 status=progress
  fi
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

if ! id "$SERVICE_USER" >/dev/null 2>&1; then
  useradd --system --home-dir "$APP_DIR" --create-home --shell /usr/sbin/nologin "$SERVICE_USER"
fi
install -d -o "$SERVICE_USER" -g "$SERVICE_USER" "$APP_DIR"

echo "Copying application files..."
rsync -a --delete \
  --exclude '.git/' --exclude '.venv/' --exclude '.uv-cache/' --exclude '.uv-python/' \
  --exclude '.env' \
  "$REPO_DIR/" "$APP_DIR/"
chown -R "$SERVICE_USER:$SERVICE_USER" "$APP_DIR"

if [[ ! -f "$APP_DIR/.env" ]]; then
  install -o "$SERVICE_USER" -g "$SERVICE_USER" -m 600 "$APP_DIR/.env.example" "$APP_DIR/.env"
else
  chown "$SERVICE_USER:$SERVICE_USER" "$APP_DIR/.env"
  chmod 600 "$APP_DIR/.env"
fi

echo "Installing uv and a stable Python 3.12 runtime..."
if ! command -v uv >/dev/null 2>&1; then
  curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR=/usr/local/bin sh
fi
export UV_PYTHON_INSTALL_DIR="$APP_DIR/.uv-python"
export UV_CACHE_DIR="$APP_DIR/.uv-cache"
chown -R "$SERVICE_USER:$SERVICE_USER" "$APP_DIR"

sudo -u "$SERVICE_USER" env \
  UV_PYTHON_INSTALL_DIR="$UV_PYTHON_INSTALL_DIR" \
  UV_CACHE_DIR="$UV_CACHE_DIR" \
  uv python install 3.12

sudo -u "$SERVICE_USER" env \
  UV_PYTHON_INSTALL_DIR="$UV_PYTHON_INSTALL_DIR" \
  UV_CACHE_DIR="$UV_CACHE_DIR" \
  uv venv --python 3.12 "$APP_DIR/.venv"

sudo -u "$SERVICE_USER" env UV_CACHE_DIR="$UV_CACHE_DIR" \
  uv pip install --python "$APP_DIR/.venv/bin/python" --no-cache -r "$APP_DIR/requirements.txt"

echo "Installing systemd service and Nginx configuration..."
install -o root -g root -m 644 "$APP_DIR/deploy/pdf-studio.service" /etc/systemd/system/pdf-studio.service
install -o root -g root -m 644 "$APP_DIR/deploy/nginx-native.conf" /etc/nginx/sites-available/pdf-studio
ln -sfn /etc/nginx/sites-available/pdf-studio /etc/nginx/sites-enabled/pdf-studio
rm -f /etc/nginx/sites-enabled/default

nginx -t
systemctl daemon-reload
systemctl enable pdf-studio
systemctl restart pdf-studio
systemctl enable nginx
systemctl restart nginx

echo "Waiting for application health endpoint..."
for attempt in {1..30}; do
  if curl --fail --silent http://127.0.0.1:8000/api/health >/dev/null; then
    break
  fi
  sleep 2
done
curl --fail http://127.0.0.1:8000/api/health

echo
echo "Deployment completed."
echo "Open: http://<EC2-PUBLIC-IP>"
echo "Health: http://<EC2-PUBLIC-IP>/api/health"
echo "Service logs: journalctl -u pdf-studio -f"
echo "Deployment log: $LOG_FILE"
