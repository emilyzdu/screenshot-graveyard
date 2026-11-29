#!/bin/sh
# Local: creates the Compute Engine VM, firewall rule and static IP, copies the
# release source (tag kiroween-2026-v1) and runs setup-vm.sh on the VM.
#   deploy/gcp/deploy.sh <project-id>
# Requires an authenticated gcloud. Uses only free-trial credit resources.
set -eu
PROJECT=${1:?project id}
REGION=us-central1; ZONE=us-central1-a; VM=sg-demo; TAG=kiroween-2026-v1
G="gcloud --project=$PROJECT --quiet"
$G services enable compute.googleapis.com
$G compute addresses describe sg-demo-ip --region=$REGION >/dev/null 2>&1 \
  || $G compute addresses create sg-demo-ip --region=$REGION --network-tier=STANDARD
IP=$($G compute addresses describe sg-demo-ip --region=$REGION --format='value(address)')
HOST="$(echo "$IP" | tr . -).sslip.io"
$G compute firewall-rules describe sg-demo-web >/dev/null 2>&1 \
  || $G compute firewall-rules create sg-demo-web --allow=tcp:80,tcp:443 --target-tags=sg-demo-web --direction=INGRESS
$G compute instances describe $VM --zone=$ZONE >/dev/null 2>&1 \
  || $G compute instances create $VM --zone=$ZONE --machine-type=e2-small \
       --image-family=ubuntu-2404-lts-amd64 --image-project=ubuntu-os-cloud \
       --boot-disk-size=20GB --boot-disk-type=pd-balanced \
       --address=sg-demo-ip --network-tier=STANDARD --tags=sg-demo-web \
       --shielded-secure-boot --metadata=enable-oslogin=TRUE
echo "waiting for SSH..."
for i in $(seq 30); do $G compute ssh $VM --zone=$ZONE --command=true >/dev/null 2>&1 && break; sleep 10; done
BUNDLE=$(mktemp -d)/sg-src.tar
git archive --format=tar "$TAG" > "$BUNDLE"
tar -rf "$BUNDLE" deploy/gcp  # the deployment files of this checkout
$G compute scp "$BUNDLE" $VM:/tmp/sg-src.tar --zone=$ZONE
$G compute ssh $VM --zone=$ZONE --command="sudo sh -c 'rm -rf /opt/sg/src && mkdir -p /opt/sg/src && umask 022 && tar -xf /tmp/sg-src.tar -C /opt/sg/src && rm /tmp/sg-src.tar && sh /opt/sg/src/deploy/gcp/setup-vm.sh $HOST'"
echo "PUBLIC_URL=https://$HOST"
