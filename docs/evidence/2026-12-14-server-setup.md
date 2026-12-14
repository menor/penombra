# Server setup script: a second run changes nothing

Measured 14 December 2026 for issue #71, on a GitHub Actions runner with Ubuntu 26.04. [The run](https://github.com/menor/penombra/actions/runs/49229752924) also passed shellcheck 0.11.0 on every script in `server/`.

`server/check-setup.sh` runs `server/setup.sh` twice. The workflow first removes the runner's own Docker, because a new server has none. The check runs again on every pull request that touches `server/`.

| Run | Changes reported |
|---|---|
| First | 12 |
| Second | 0 |

The script's own count could be wrong, so the check also compares the system after each run. It covers every file in `/etc` and the deploy user's home (content, mode, owner, change time), packages, accounts, systemd units and firewall rules. `diff` found 0 differences in 8,861 lines.

## Result on the machine

```text
PASS: refused runs change nothing
PASS: the second run changed nothing (8861 snapshot lines compared)
PASS: deploy logs in with its key and runs docker
PASS: the admin still logs in with a key
PASS: root login with a valid key is refused
PASS: password login is refused
```

- **Refused runs:** the script stops before any change when the admin has no SSH key, or when the deploy key is missing or malformed. Without the first guard it could lock the maintainer out.
- **Password login:** the check first turns passwords on in `50-cloud-init.conf`, as a cloud image can. The script's `00-penombra.conf` wins.
- **Firewall:** incoming traffic is denied by default. Ports 22, 80 and 443 are open.

## Not yet verified

- The wizard has not run against the real consoles. Issue #72 does that.
- The setup script has not run on an OVHcloud VPS. The runner has the same Ubuntu version, not the same image.
- The automatic reboot at 04:00 is configured, not observed.
