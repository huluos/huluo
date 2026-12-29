#!/usr/bin/env bash
# V1.5 一键复现：解压（zip 内文件名为 GBK）→ 跑包内一键验证 → 跑独立复核
# 用法：bash verification/V1.5复现.sh
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ZIP="$(find "$(cd "$HERE/.." && pwd)/.attachments" -name "*画饼鉴定所_V1.5_开发资料包.zip" -print -quit)"
[ -z "$ZIP" ] && { echo "未找到 V1.5 压缩包"; exit 1; }
RUN=/tmp/v15-verify
rm -rf "$RUN"; mkdir -p "$RUN"
python3 - "$ZIP" "$RUN" <<'PY'
import sys, zipfile, os
src, dest = sys.argv[1], sys.argv[2]
z = zipfile.ZipFile(src)
for i in z.infolist():
    name = i.filename if (i.flag_bits & 0x800) else i.filename.encode('cp437').decode('gbk', 'replace')
    p = os.path.join(dest, name)
    if i.is_dir():
        os.makedirs(p, exist_ok=True); continue
    os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p, 'wb').write(z.read(i))
PY
PKG="$(find "$RUN" -maxdepth 2 -name '一键验证.cjs' -printf '%h\n' -quit)"
echo "包目录：$PKG"
cd "$PKG"
echo "================ 1) 包内 一键验证.cjs ================"
node 一键验证.cjs; echo "[exit=$?]"
echo "================ 2) 包内 规则校验.cjs ================"
node 规则校验.cjs; echo "[exit=$?]"
echo "================ 3) 独立复核（45 项断言）================"
node "$HERE/V1.5复核.cjs" "$PKG"; echo "[exit=$?]"
