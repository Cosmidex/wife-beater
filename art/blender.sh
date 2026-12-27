#!/bin/sh
# Usage: art/blender.sh dottie|harold export   (rebuilds public/models/*.glb)
#        art/blender.sh dottie only=walk "shot=walk:0.25:0.6" tag=x   (renders to art/preview)
BLENDER="${BLENDER:-/c/Program Files (x86)/Steam/steamapps/common/Blender/blender.exe}"
who="$1"; shift
"$BLENDER" -b --factory-startup --python-exit-code 1 --python "$(dirname "$0")/$who.py" -- "$@" 2>&1 | grep -E "Error|Traceback|File .*art|WARN" 
exit 0
