#!/bin/sh
# Run on the Azure host as root from the extracted service directory.
set -eu
cd "$(dirname "$0")"
test "$(id -u)" = 0
runtime=${1:-/usr/bin/node}
test -x "$runtime"
if ! systemctl is-active --quiet vishant-assets && ss -H -ltn 'sport = :4386' | grep -q .; then
  echo 'Port 4386 already in use' >&2
  exit 1
fi
umask 077
if [ ! -e /etc/vishant-assets.env ]; then
  printf 'ASSET_SERVICE_KEY=%s\n' "$(openssl rand -hex 32)" > /etc/vishant-assets.env
fi
install -d -m 755 /opt/vishant-assets
install -m 755 "$runtime" /opt/vishant-assets/node
/opt/vishant-assets/node --check service.mjs
install -m 644 service.mjs /opt/vishant-assets/service.mjs
install -m 644 vishant-assets.service /etc/systemd/system/vishant-assets.service
systemctl daemon-reload
systemctl enable vishant-assets
systemctl restart vishant-assets
curl --retry 5 --retry-connrefused --max-time 4 -fsS http://127.0.0.1:4386/health
echo 'Image service ready on loopback port 4386.'
