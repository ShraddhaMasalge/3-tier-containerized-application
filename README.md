# PDF Studio — Interactive All-in-One PDF Web App

Full-stack PDF application using FastAPI, PyMuPDF, pikepdf, LibreOffice, qpdf and a responsive JavaScript frontend.

## Features

- PDF editing, annotation, rotation, page numbering, watermarking and cropping
- Merge, split, organize, remove and extract pages; repair and compress PDFs
- Image/Office/HTML to PDF and PDF to JPG/Word/PowerPoint/Excel
- PDF protection, unlocking, signing and comparison
- Summarization, translation and PDF-to-Markdown
- Optional Gemini/OpenAI keys; built-in extractive summarization works without keys

## AWS EC2 deployment — native Ubuntu (recommended for this project)

The maintained installer supports Ubuntu and uses a managed Python 3.12 runtime via `uv`. This avoids depending on the system Python version shipped with Ubuntu 26.04. It configures a dedicated `pdfstudio` service account, systemd, Nginx and one Uvicorn worker.

### Important EC2 sizing

For the current t3.small (2 GiB RAM), use at least a **20 GiB gp3 root EBS volume**. The original instance root disk in this deployment was only 8.6 GiB with 3.7 GiB free; that is not enough for LibreOffice, fonts, Python packages and temporary PDF conversion files.

PDF/Office conversion is memory-intensive. The t3.small can be used for light testing with swap enabled, but large files or concurrent users may run out of memory. Keep uploads to 50 MB and test with small documents first. For regular or concurrent use, move to t3.medium or larger.

### 1. Prepare HTTPS and network access

Prepare the domain, issued ACM certificate, existing EC2 instance and IAM role, VPC, and public subnets. The CloudFormation template in [Production deployment requirements](#production-deployment-requirements) creates the ALB, Cognito user pool, S3 bucket, and scoped role policy. Point your domain at the ALB after the stack deploys.

- ALB security group: inbound HTTP TCP 80 (redirects to HTTPS) and HTTPS TCP 443 from the intended audience.
- EC2 security group: SSH TCP 22 from your public IP only; HTTP TCP 80 from the ALB security group only.
- Keep TCP 8000 closed to all public sources.

### 2. Expand the root EBS volume before installing

In AWS Console: EC2 > Instances > select your instance > Storage > click the root EBS volume > Modify volume > set size to **20 GiB** (gp3) > Modify.

After the volume modification completes, SSH into the instance and inspect the device:
```bash
lsblk -f
df -h /
```

For the common Ubuntu NVMe + ext4 layout (`/dev/nvme0n1` with root partition `/dev/nvme0n1p1`), run:
```bash
sudo apt-get update
sudo apt-get install -y cloud-guest-utils
sudo growpart /dev/nvme0n1 1
sudo resize2fs /dev/nvme0n1p1
df -h /
```
If `lsblk -f` shows a different device or filesystem (for example XFS), use the matching device and filesystem grow command.

### 3. Upload the project to EC2

From your local computer, in the directory containing the extracted `pdf-studio` folder:
```bash
scp -i your-key.pem -r pdf-studio ubuntu@YOUR_EC2_PUBLIC_IP:~/
```

Connect:
```bash
ssh -i your-key.pem ubuntu@YOUR_EC2_PUBLIC_IP
cd ~/pdf-studio
```

### 4. Configure environment variables

```bash
cp .env.example .env
nano .env
```

Fill in the Cognito, S3, and AWS region values described in [Production deployment requirements](#production-deployment-requirements). Leave AI keys blank if you do not have them. Keep `.env` private and do not add AWS access keys; S3 access uses the EC2 instance role.

### 5. Run the installer

Run from the project root:
```bash
sudo bash deploy/ec2-setup.sh
```

The script installs LibreOffice, qpdf, Poppler, fonts, Nginx, Python, and the systemd service. It starts the services and checks `/api/health`.

### 6. Verify deployment

```bash
sudo systemctl status pdf-studio --no-pager
sudo systemctl status nginx --no-pager
curl -f http://127.0.0.1:8000/api/health
```

Open `https://YOUR_DOMAIN` through the ALB. Do not use the EC2 public IP for normal access.

Useful troubleshooting:
```bash
sudo journalctl -u pdf-studio -n 100 --no-pager
sudo tail -n 100 /var/log/nginx/error.log
sudo nginx -t
sudo systemctl restart pdf-studio nginx
free -h
df -h /
```

### 7. Updating the application

Upload the changed project files to `~/pdf-studio`, then rerun:
```bash
cd ~/pdf-studio
sudo bash deploy/ec2-setup.sh
```
The installer preserves the production `.env` file and existing virtual environment, and restarts the service.

### 8. Network boundary

TLS terminates at the ALB. It forwards HTTP to Nginx on EC2 over the VPC. The EC2 security group must accept port 80 only from the ALB security group. Do not expose the app on public HTTP. Webcam access works through the HTTPS domain.
## Optional Docker deployment

Docker Compose is included, but the native deployment above is the recommended path for this t3.small. The Docker image includes LibreOffice and is disk/RAM intensive. If using Docker, expand EBS storage first and monitor `docker stats`; do not run both native and Docker deployments on the same ports.

## Project layout

```text
pdf-studio/
├── app/
│   ├── main.py
│   ├── pdf_ops.py
│   ├── converters.py
│   └── intelligence.py
├── static/
├── deploy/
│   ├── ec2-setup.sh
│   ├── nginx.conf
│   └── pdf-studio.service
├── Dockerfile
├── docker-compose.yml
├── requirements.txt
└── .env.example
```

Authentication and private document history are implemented in `app/auth.py`, `app/document_store.py`, and `static/auth.js`. The AWS stack template is `infra/production.yaml`.

## Notes / limitations

- Scanned PDFs without selectable text cannot be summarized or translated by the text-based intelligence features; OCR is not included.
- PDF-to-Word conversion and Office-to-PDF conversion can be imperfect for complex documents.
- Large or concurrent conversions may exceed the memory available on a t3.small.

## Production deployment requirements

The application applies per-file and combined-request upload limits, Nginx API rate limiting, server-side error logging, Cognito access-token verification, per-user document ownership, and private S3 document history. S3 writes request server-side encryption. The supplied [lifecycle rule](deploy/s3-lifecycle.json) expires current and noncurrent document versions after seven days. The user can also delete a history item immediately from the workspace.

### Provision the AWS stack

`infra/production.yaml` creates the Cognito user pool and public PKCE app client, private S3 bucket with seven-day expiry, scoped S3 policy on your existing EC2 role, and an HTTPS ALB in front of your existing EC2 instance. It requires these prerequisites:

- A registered domain and an **issued ACM certificate in the same AWS region**.
- The VPC ID and two public subnet IDs for the ALB.
- The existing EC2 instance ID, attached IAM role name, and instance security group ID.
- A globally unique lowercase S3 bucket name and Cognito domain prefix.

Remove existing public inbound rules for EC2 ports 80 and 8000. The stack adds port 80 from the ALB security group; keep SSH 22 restricted to your own IP. Choose an HTTPS source CIDR for the ALB, such as your IP for a private pilot or `0.0.0.0/0` for public sign-in.

Deploy the stack with the required values:

```bash
aws cloudformation deploy \
  --template-file infra/production.yaml \
  --stack-name pdf-studio-prod \
  --capabilities CAPABILITY_NAMED_IAM \
  --parameter-overrides \
    AppDomainName=pdf.example.com \
    CertificateArn=arn:aws:acm:REGION:ACCOUNT:certificate/CERTIFICATE_ID \
    CognitoDomainPrefix=UNIQUE_PREFIX \
    VpcId=vpc-xxxxxxxx \
    PublicSubnetA=subnet-aaaaaaaa \
    PublicSubnetB=subnet-bbbbbbbb \
    Ec2InstanceId=i-xxxxxxxx \
    Ec2InstanceRoleName=INSTANCE_ROLE_NAME \
    ExistingEc2SecurityGroupId=sg-xxxxxxxx \
    DocumentBucketName=UNIQUE_BUCKET_NAME \
    AllowedCidr=YOUR_PUBLIC_IP/32
```

Use `aws cloudformation describe-stacks --stack-name pdf-studio-prod` to get the ALB DNS name and Cognito outputs. Create a DNS alias/CNAME from `AppDomainName` to the ALB DNS name. Remove any old EC2 security-group ingress rule allowing port 80 from the internet after the stack is ready.

Set these values in the production `.env` on EC2:

```dotenv
AWS_REGION=YOUR_AWS_REGION
COGNITO_REGION=YOUR_AWS_REGION
COGNITO_USER_POOL_ID=YOUR_USER_POOL_ID
COGNITO_APP_CLIENT_ID=YOUR_PUBLIC_APP_CLIENT_ID
COGNITO_DOMAIN=https://YOUR_COGNITO_HOSTED_UI_DOMAIN
DOCUMENTS_S3_BUCKET=YOUR_PRIVATE_BUCKET
DOCUMENT_RETENTION_DAYS=7
```

Copy the CloudFormation outputs into `.env`, set `DOCUMENT_RETENTION_DAYS=7`, and run `sudo bash deploy/ec2-setup.sh`. The template configures S3 lifecycle deletion. If you apply `deploy/s3-lifecycle.json` to an existing bucket yourself, merge it with existing lifecycle rules instead of replacing unrelated rules.

Nginx rate limiting still helps bound request bursts, but it does not replace an AWS WAF/DDoS policy or a worker queue. Conversion remains in-process on one Uvicorn worker, so this is a small single-instance service. AI and translation providers receive extracted document text when those features are used; configure provider privacy and retention terms accordingly.
