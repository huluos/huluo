#!/usr/bin/env bash
# 一键复现 V1.4 数据校验：官方脚本 + 两项独立复核
# 用法：bash verification/复现校验.sh
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
SRC="$(cd "$HERE/.." && pwd)/.attachments"
RUN="/tmp/v14-verify"

rm -rf "$RUN" && mkdir -p "$RUN"
for pat in "V1.4案件路由与制作清单.csv" "V1.4基础行动与条件明细.csv" "V1.4经济对照.csv" "V1.4规则校验.cjs"; do
  f="$(find "$SRC" -name "*$pat" -print -quit)"
  if [ -z "$f" ]; then echo "缺少附件：$pat"; exit 1; fi
  cp "$f" "$RUN/$pat"
done
cp "$HERE/lib.cjs" "$HERE/经济复核.cjs" "$HERE/案件行动复核.cjs" "$RUN/"

cd "$RUN"
echo "================ 1) 官方 V1.4规则校验.cjs ================"
node V1.4规则校验.cjs; echo "[exit=$?]"
echo "================ 2) 经济表独立复核（63列×3200行）================"
node 经济复核.cjs; echo "[exit=$?]"
echo "================ 3) 案件表/行动表独立复核 ================"
node 案件行动复核.cjs; echo "[exit=$?]"
echo "（工作目录：$RUN）"
