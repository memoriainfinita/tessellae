#!/usr/bin/env bash
# Runs the self-driving page (index.html?auto=1) under Orca with a debug log, in the
# logged-in GNOME session of the VM. Run over SSH as the desktop user.
# Leaves the system as it was: restores the a11y gsettings, stops Firefox, Orca and
# the local server. VM audio is turned off from the host beforehand (VBoxManage).
set -u
LAB="$HOME/docker/orca-lab"
PERFIL="$HOME/snap/firefox/common/orca-lab-perfil"
LOG="$LAB/orca-debug.log"
PUERTO=8765

export XDG_RUNTIME_DIR="/run/user/$(id -u)"
export DBUS_SESSION_BUS_ADDRESS="unix:path=$XDG_RUNTIME_DIR/bus"
export WAYLAND_DISPLAY="${WAYLAND_DISPLAY:-wayland-0}"
export DISPLAY="${DISPLAY:-:0}"
export GNOME_ACCESSIBILITY=1

antes_sr=$(gsettings get org.gnome.desktop.a11y.applications screen-reader-enabled)
antes_tk=$(gsettings get org.gnome.desktop.interface toolkit-accessibility)
echo "gsettings antes: screen-reader=$antes_sr toolkit=$antes_tk"

limpiar() {
  pkill -f "$PERFIL" 2>/dev/null
  orca --quit 2>/dev/null || pkill -x orca 2>/dev/null
  [ -n "${SRV:-}" ] && kill "$SRV" 2>/dev/null
  gsettings set org.gnome.desktop.a11y.applications screen-reader-enabled "$antes_sr"
  gsettings set org.gnome.desktop.interface toolkit-accessibility "$antes_tk"
  echo "restaurado"
}
trap limpiar EXIT

rm -f "$LOG"
rm -rf "$PERFIL"; mkdir -p "$PERFIL"
cat > "$PERFIL/user.js" <<'EOF'
user_pref("accessibility.force_disabled", 0);
user_pref("media.volume_scale", "0.0");
user_pref("browser.aboutwelcome.enabled", false);
user_pref("browser.startup.homepage_override.mstone", "ignore");
user_pref("datareporting.policy.dataSubmissionEnabled", false);
user_pref("toolkit.telemetry.reportingpolicy.firstRun", false);
user_pref("browser.shell.checkDefaultBrowser", false);
EOF

python3 -m http.server "$PUERTO" --bind 127.0.0.1 --directory "$LAB" >/dev/null 2>&1 &
SRV=$!
sleep 1

gsettings set org.gnome.desktop.interface toolkit-accessibility true
orca --replace --debug-file="$LOG" >/dev/null 2>&1 &
sleep 5

firefox --new-instance --profile "$PERFIL" "http://127.0.0.1:$PUERTO/07-nvda/index.html?auto=1" >/dev/null 2>&1 &
# 6 s initial wait in the page + 24 steps x 3 s, plus margin.
sleep 95
echo "fin de la espera"
