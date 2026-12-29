#!/bin/sh
# Turns on automatic publishing. Run once on the server, as root.
set -eu
cd "$(dirname "$0")"
install -m 755 update.sh /usr/local/bin/portfolio-update
install -m 644 portfolio-update.service portfolio-update.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now portfolio-update.timer
systemctl list-timers portfolio-update.timer --no-pager
