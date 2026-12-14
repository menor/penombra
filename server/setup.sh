#!/usr/bin/env bash
#
# Configures the Penombra server: deploy user, SSH, firewall, updates, Docker.
# Safe to rerun: each step changes only what differs, then prints "changed" or "ok".
#
# Run on the server, from an account with sudo that logs in with an SSH key:
#   sudo bash setup.sh 'ssh-ed25519 AAAA... penombra-deploy'
# The argument is the deploy user's public key. It replaces the previous one.
# Without it, a rerun keeps the current key.

set -euo pipefail
export LC_ALL=C DEBIAN_FRONTEND=noninteractive

DEPLOY_USER=deploy
OPEN_PORTS=(22 80 443) # SSH, HTTP, HTTPS
CHANGES=0

changed() { CHANGES=$((CHANGES + 1)); printf 'changed  %s\n' "$1"; }
ok()      { printf 'ok       %s\n' "$1"; }
die()     { printf 'error    %s\n' "$1" >&2; exit 1; }

# write_file PATH writes stdin to PATH when the content differs.
write_file() {
  local path="$1" content
  content=$(cat)
  if [[ -f "$path" && "$(cat "$path")" == "$content" ]]; then ok "$path"; return; fi
  printf '%s\n' "$content" > "$path"
  chmod 0644 "$path"
  changed "$path"
}

install_packages() {
  local package missing=()
  for package in "$@"; do
    [[ "$(dpkg-query -W -f='${db:Status-Status}' "$package" 2>/dev/null)" == installed ]] ||
      missing+=("$package")
  done
  if (( ${#missing[@]} == 0 )); then ok "packages: $*"; return; fi
  # A new server may still run its first automatic update. Wait for its lock.
  apt-get -o DPkg::Lock::Timeout=300 -qq update
  apt-get -o DPkg::Lock::Timeout=300 -qq -y install "${missing[@]}"
  changed "packages: ${missing[*]}"
}

enable_unit() {
  if systemctl is-enabled --quiet "$1" && systemctl is-active --quiet "$1"; then
    ok "$1 enabled"
    return
  fi
  systemctl enable --quiet --now "$1"
  changed "$1 enabled"
}

# Stops before any change when the run would fail later or lock the admin out.
check_preconditions() {
  local admin_home
  (( EUID == 0 )) || die "run with sudo"
  grep -qx 'ID=ubuntu' /etc/os-release || die "this script supports Ubuntu only"

  if [[ -n "$DEPLOY_KEY" ]]; then
    if [[ "$DEPLOY_KEY" == *$'\n'* ]] || ! ssh-keygen -lf - <<< "$DEPLOY_KEY" > /dev/null 2>&1; then
      die "the argument is not one SSH public key"
    fi
  elif [[ ! -s "/home/$DEPLOY_USER/.ssh/authorized_keys" ]]; then
    die "pass the deploy user's public key as the argument"
  fi

  # SSH will accept keys only and refuse root, so the sudo account needs a key.
  [[ -n "${SUDO_USER:-}" && "$SUDO_USER" != root ]] ||
    die "run with sudo from a normal account, because root login gets disabled"
  admin_home=$(getent passwd "$SUDO_USER" | cut -d: -f6)
  ssh-keygen -lf "$admin_home/.ssh/authorized_keys" > /dev/null 2>&1 ||
    die "$SUDO_USER has no SSH key, so this run would lock you out"
}

setup_docker() {
  local key=/etc/apt/keyrings/docker.asc
  if [[ -s "$key" ]]; then
    ok "$key"
  else
    install -m 0755 -d /etc/apt/keyrings
    # Download to a temporary name, so a broken download is never taken for the key.
    curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o "$key.tmp"
    chmod 0644 "$key.tmp"
    mv "$key.tmp" "$key"
    changed "$key"
  fi
  write_file /etc/apt/sources.list.d/docker.sources << EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: $(sed -n 's/^VERSION_CODENAME=//p' /etc/os-release)
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: $key
EOF
  install_packages docker-ce docker-ce-cli containerd.io docker-compose-plugin
  enable_unit docker.service
}

setup_deploy_user() {
  local ssh_dir="/home/$DEPLOY_USER/.ssh"
  if id "$DEPLOY_USER" > /dev/null 2>&1; then
    ok "user $DEPLOY_USER"
  else
    # useradd leaves the password locked, so the key is the only way in.
    useradd --create-home --shell /bin/bash "$DEPLOY_USER"
    changed "user $DEPLOY_USER"
  fi

  if id -nG "$DEPLOY_USER" | grep -qw docker; then
    ok "$DEPLOY_USER in group docker"
  else
    usermod -aG docker "$DEPLOY_USER"
    changed "$DEPLOY_USER in group docker"
  fi

  if [[ -z "$DEPLOY_KEY" || "$(cat "$ssh_dir/authorized_keys" 2>/dev/null)" == "$DEPLOY_KEY" ]]; then
    ok "$DEPLOY_USER SSH key"
  else
    install -d -m 0700 -o "$DEPLOY_USER" -g "$DEPLOY_USER" "$ssh_dir"
    install -m 0600 -o "$DEPLOY_USER" -g "$DEPLOY_USER" /dev/stdin "$ssh_dir/authorized_keys" \
      <<< "$DEPLOY_KEY"
    changed "$DEPLOY_USER SSH key"
  fi
}

setup_ssh() {
  # sshd keeps the first value it reads. "00" sorts before cloud-init's "50" file,
  # which turns passwords on.
  write_file /etc/ssh/sshd_config.d/00-penombra.conf << 'EOF'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
EOF
  install -d -m 0755 /run/sshd # sshd -t needs it, and it is absent until sshd starts
  sshd -t
  # Every run reloads, so a run that stopped before this line is repaired by the next.
  systemctl try-reload-or-restart ssh.service
}

setup_firewall() {
  local port rules status summary="firewall: ${OPEN_PORTS[*]}"
  rules=$(printf 'ufw allow %s/tcp\n' "${OPEN_PORTS[@]}")
  status=$(ufw status verbose)
  if [[ "$(ufw show added | grep '^ufw')" == "$rules" &&
    "$status" == *"Status: active"* && "$status" == *"Default: deny (incoming)"* ]]; then
    ok "$summary"
    return
  fi
  # Start from zero, so no rule outside this list survives.
  ufw --force reset > /dev/null
  ufw default deny incoming > /dev/null
  ufw default allow outgoing > /dev/null
  for port in "${OPEN_PORTS[@]}"; do ufw allow "$port/tcp" > /dev/null; done
  ufw --force enable > /dev/null
  changed "$summary"
}

setup_updates() {
  # Kernel fixes apply only after a reboot. It happens at 04:00, and only when needed.
  write_file /etc/apt/apt.conf.d/52penombra-updates << 'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "04:00";
EOF
  enable_unit apt-daily.timer
  enable_unit apt-daily-upgrade.timer
}

main() {
  DEPLOY_KEY="${1:-}"
  check_preconditions
  install_packages ca-certificates curl ufw unattended-upgrades
  setup_docker
  setup_deploy_user
  setup_ssh
  setup_firewall
  setup_updates
  printf '\n%s changes\n' "$CHANGES"
}

main "$@"
