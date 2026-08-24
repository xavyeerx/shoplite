#!/usr/bin/env bash
set -euo pipefail

mode="${1:-all}"
duration="${2:-60}"
disk_file="/tmp/shoplite-observability-disk-test.bin"

if ! command -v stress-ng >/dev/null 2>&1; then
  echo "Install first: sudo apt-get update && sudo apt-get install -y stress-ng"
  exit 1
fi

cleanup() { rm -f "$disk_file"; }
trap cleanup EXIT INT TERM

case "$mode" in
  cpu)
    echo "Starting CPU stress for ${duration}s."
    stress-ng --cpu 0 --timeout "${duration}s"
    ;;
  ram)
    echo "Starting RAM stress at 70% for ${duration}s."
    stress-ng --vm 1 --vm-bytes 70% --timeout "${duration}s"
    ;;
  disk)
    echo "Writing a temporary 1 GB disk file."
    dd if=/dev/zero of="$disk_file" bs=1M count=1024 status=progress
    echo "Disk file created. Keep this process running until the disk alert fires, then press Ctrl+C."
    while true; do sleep 5; done
    ;;
  all)
    echo "Starting CPU, RAM, and temporary disk stress for ${duration}s."
    stress-ng --cpu 0 --vm 1 --vm-bytes 70% --timeout "${duration}s" &
    stress_pid=$!
    dd if=/dev/zero of="$disk_file" bs=1M count=1024 status=progress
    wait "$stress_pid"
    ;;
  *)
    echo "Usage: $0 {cpu|ram|disk|all} [duration-seconds]"
    exit 2
    ;;
esac

echo "Stress finished. Temporary disk file removed."