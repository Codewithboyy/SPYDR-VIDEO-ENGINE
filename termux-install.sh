#!/data/data/com.termux/files/usr/bin/bash
set -e
pkg update -y
pkg upgrade -y
pkg install -y python nodejs-lts ffmpeg unzip
echo
echo "Dependencies installed."
echo "Now extract SPYDR-VIDEO-ENGINE.zip, then run:"
echo "cd ~/SPYDR-VIDEO-ENGINE && npm install && python -m http.server 8000 --bind 127.0.0.1"
