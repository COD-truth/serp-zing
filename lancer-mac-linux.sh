#!/bin/sh
cd "$(dirname "$0")/dist" && echo "SERP-ZING: http://localhost:8080" && (xdg-open http://localhost:8080 || open http://localhost:8080) 2>/dev/null &
cd "$(dirname "$0")/dist" && python3 -m http.server 8080
