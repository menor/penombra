#!/usr/bin/env bash
#
# Runs setup.sh twice and checks the result. For a throwaway Ubuntu machine only:
# it rewrites SSH, the firewall and Docker. CI runs it (.github/workflows/server.yml).

set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
[[ "${CI:-}" == true ]] || { echo "refusing to run outside CI" >&2; exit 1; }

WORK=$(mktemp -d)
SSH_OPTIONS=(-o BatchMode=yes -o IdentitiesOnly=yes
  -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile="$WORK/known_hosts")

fail() { echo "FAIL: $1" >&2; exit 1; }
pass() { echo "PASS: $1"; }

# Everything setup.sh can touch: file contents, modes, owners, change times,
# packages, accounts, units and firewall rules.
snapshot() {
  sudo find /etc /home/deploy -printf '%p %m %u:%g %C@ %l\n' | sort
  sudo find /etc /home/deploy -type f -exec sha256sum {} + | sort -k 2
  dpkg-query -W
  getent passwd
  getent group
  systemctl list-unit-files --no-pager
  sudo ufw status verbose
}

# refused NAME ARGS... expects SSH to reach the server and be denied by it.
refused() {
  local name="$1" output
  shift
  if output=$(ssh "${SSH_OPTIONS[@]}" "$@" true 2>&1); then fail "$name was accepted"; fi
  [[ "$output" == *"Permission denied (publickey)"* ]] || fail "$name: $output"
  pass "$name is refused"
}

ssh-keygen -q -t ed25519 -N '' -C admin -f "$WORK/admin"
ssh-keygen -q -t ed25519 -N '' -C penombra-deploy -f "$WORK/deploy"
deploy_key=$(cat "$WORK/deploy.pub")

echo "== Guards"
rm -f ~/.ssh/authorized_keys
if sudo bash setup.sh "$deploy_key"; then fail "ran with no admin key"; fi
install -d -m 0700 ~/.ssh
install -m 0600 "$WORK/admin.pub" ~/.ssh/authorized_keys
if sudo bash setup.sh; then fail "ran with no deploy key"; fi
if sudo bash setup.sh "not a key"; then fail "ran with a bad deploy key"; fi
if id deploy 2> /dev/null; then fail "a refused run changed the system"; fi
pass "refused runs change nothing"

# Cloud images can turn passwords on in this file. setup.sh must override it.
echo 'PasswordAuthentication yes' | sudo tee /etc/ssh/sshd_config.d/50-cloud-init.conf

echo "== First run"
sudo bash setup.sh "$deploy_key"
snapshot > "$WORK/first"

echo "== Second run"
sudo bash setup.sh "$deploy_key" | tee "$WORK/second.log"
snapshot > "$WORK/second"
grep -qx '0 changes' "$WORK/second.log" || fail "the second run reported changes"
diff "$WORK/first" "$WORK/second" || fail "the second run changed the system"
pass "the second run changed nothing ($(wc -l < "$WORK/first") snapshot lines compared)"

echo "== Result"
ssh "${SSH_OPTIONS[@]}" -i "$WORK/deploy" deploy@localhost 'docker ps && docker compose version'
pass "deploy logs in with its key and runs docker"
ssh "${SSH_OPTIONS[@]}" -i "$WORK/admin" "$USER@localhost" true
pass "the admin still logs in with a key"

sudo install -D -m 0600 "$WORK/admin.pub" /root/.ssh/authorized_keys
refused "root login with a valid key" -i "$WORK/admin" root@localhost
refused "password login" -o PubkeyAuthentication=no deploy@localhost

sudo ufw status verbose
systemctl list-timers --no-pager apt-daily.timer apt-daily-upgrade.timer
apt-config dump | grep -E 'Periodic|Automatic-Reboot'
