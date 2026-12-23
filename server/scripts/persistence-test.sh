#!/usr/bin/env bash
# persistence-test.sh
# 自动验证 tsx watch 重启后数据持久化是否正常
#
# 流程：创建数据 → 触发 tsx watch 重启 → 验证数据恢复
#
# 用法：
#   bash server/scripts/persistence-test.sh
#   或 npm run test:persistence
#
# 前提：npm run dev 已在运行（后端 localhost:3000）

# === 配置 ===
SERVER_URL="http://localhost:3000"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SERVER_DIR="$(dirname "$SCRIPT_DIR")"
INDEX_FILE="${SERVER_DIR}/src/index.ts"

# === 颜色 ===
if [ -t 1 ]; then
  GREEN='\033[0;32m'
  RED='\033[0;31m'
  YELLOW='\033[1;33m'
  CYAN='\033[0;36m'
  BOLD='\033[1m'
  NC='\033[0m'
else
  GREEN=''; RED=''; YELLOW=''; CYAN=''; BOLD=''; NC=''
fi

pass=0
fail=0

# === 工具函数 ===

# 从 stdin JSON 中取字段值
json_get() {
  local key="$1"
  python3 -c "
import sys, json
try:
    d = json.load(sys.stdin)
    val = d.get('${key}', None)
    if val is None:
        print('null')
    elif isinstance(val, bool):
        print('true' if val else 'false')
    else:
        print(val)
except Exception as e:
    print(f'ERROR:{e}')
"
}

# 从 JSON 数组中取第 idx 个元素的某字段
json_get_at() {
  local idx="$1"
  local key="$2"
  python3 -c "
import sys, json
try:
    d = json.load(sys.stdin)
    val = d[${idx}]['${key}']
    if val is None:
        print('null')
    elif isinstance(val, bool):
        print('true' if val else 'false')
    else:
        print(val)
except Exception as e:
    print(f'ERROR:{e}')
"
}

# JSON 数组长度
json_len() {
  python3 -c "
import sys, json
try:
    d = json.load(sys.stdin)
    print(len(d))
except:
    print('-1')
"
}

# 等待服务器就绪，最多等 max_wait 秒
wait_server() {
  local max_wait="$1"
  for i in $(seq 1 "$max_wait"); do
    if curl -sf "$SERVER_URL/health" >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
  done
  return 1
}

# 触发 tsx watch 重启：在 index.ts 中更新 restart-marker 注释
# 用纯 bash 的 grep/mv 操作，避免 Python 跨平台路径问题
trigger_restart() {
  local marker="restart-marker:"
  # 过滤掉旧的 marker 行
  grep -v "$marker" "$INDEX_FILE" > "${INDEX_FILE}.tmp" 2>/dev/null || true
  # 追加新 marker（时间戳每次不同，确保内容变更）
  echo "// restart-marker: $(date +%s%N)" >> "${INDEX_FILE}.tmp"
  mv "${INDEX_FILE}.tmp" "$INDEX_FILE"
}

# 清理 restart-marker
cleanup_marker() {
  local marker="restart-marker:"
  grep -v "$marker" "$INDEX_FILE" > "${INDEX_FILE}.tmp" 2>/dev/null || true
  if [ -s "${INDEX_FILE}.tmp" ]; then
    mv "${INDEX_FILE}.tmp" "$INDEX_FILE"
  else
    rm -f "${INDEX_FILE}.tmp"
  fi
}

# 断言失败时终止脚本
assert_fail_exit() {
  local label="$1"
  printf "\n${RED}>>> FAIL: %s${NC}\n" "$label"
  printf "${RED}>>> 验证失败，脚本终止${NC}\n\n"
  cleanup_marker 2>/dev/null || true
  exit 1
}

# 断言相等 — 失败即停
assert_eq() {
  local actual="$1"
  local expected="$2"
  local label="$3"
  if [ "$actual" = "$expected" ]; then
    printf "  ${GREEN}PASS${NC}  %s\n" "$label"
    ((pass++))
  else
    printf "  ${RED}FAIL${NC}  %s\n" "$label"
    printf "        expected: %s\n" "$expected"
    printf "        actual:   %s\n" "$actual"
    assert_fail_exit "$label"
  fi
}

# 断言不为空 — 失败即停
assert_not_empty() {
  local val="$1"
  local label="$2"
  if [ -n "$val" ] && [ "$val" != "null" ] && [[ "$val" != ERROR:* ]]; then
    printf "  ${GREEN}PASS${NC}  %s\n" "$label"
    ((pass++))
  else
    printf "  ${RED}FAIL${NC}  %s\n" "$label"
    printf "        value: '%s'\n" "$val"
    assert_fail_exit "$label"
  fi
}

# === 主流程 ===

echo ""
printf "${BOLD}${CYAN}==========================================\n"
printf " 持久化重启验证脚本\n"
printf "==========================================${NC}\n"
echo ""

# ---------- [1/6] 检查后端 ----------
printf "${BOLD}[1/6] 检查后端服务器${NC}\n"
if ! curl -sf "$SERVER_URL/health" >/dev/null 2>&1; then
  printf "  ${RED}FAIL${NC}  后端未运行，请先执行 ${YELLOW}npm run dev${NC}\n"
  exit 1
fi
HEALTH=$(curl -s "$SERVER_URL/health")
printf "  ${GREEN}OK${NC}    后端运行中 ($HEALTH)\n"

# ---------- [2/6] 创建测试数据 ----------
printf "${BOLD}[2/6] 创建测试数据${NC}\n"

# 教师登录
TEACHER_TOKEN=$(curl -s -X POST "$SERVER_URL/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"username":"teacher","password":"123456"}' | json_get token)
assert_not_empty "$TEACHER_TOKEN" "教师登录获取 token"

# 创建作业（标题带时间戳，确保唯一性）
TIMESTAMP=$(date +%s)
ASSIGN_TITLE="持久化验证_${TIMESTAMP}"
ASSIGN_RESP=$(curl -s -X POST "$SERVER_URL/api/assignments" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TEACHER_TOKEN" \
  -d "{\"title\":\"${ASSIGN_TITLE}\",\"description\":\"脚本自动创建\",\"deadline\":\"2027-06-01T23:59:00Z\"}")
ASSIGN_ID=$(echo "$ASSIGN_RESP" | json_get id)
ASSIGN_CREATED_AT=$(echo "$ASSIGN_RESP" | json_get created_at)
assert_not_empty "$ASSIGN_ID" "教师创建作业 (title=${ASSIGN_TITLE})"
printf "  ${CYAN}      created_at=%s${NC}\n" "$ASSIGN_CREATED_AT"

# 学生登录
STUDENT_TOKEN=$(curl -s -X POST "$SERVER_URL/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"username":"student","password":"123456"}' | json_get token)
assert_not_empty "$STUDENT_TOKEN" "学生登录获取 token"

# 学生提交作业
SUBMIT_CONTENT="脚本自动提交_${TIMESTAMP}"
SUBMIT_RESP=$(curl -s -X POST "$SERVER_URL/api/assignments/$ASSIGN_ID/submissions" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $STUDENT_TOKEN" \
  -d "{\"content\":\"${SUBMIT_CONTENT}\"}")
SUBMISSION_ID=$(echo "$SUBMIT_RESP" | json_get id)
assert_not_empty "$SUBMISSION_ID" "学生提交作业"

# 教师评分
GRADE_VALUE=88
FEEDBACK_TEXT="脚本自动评分_${TIMESTAMP}"
GRADE_RESP=$(curl -s -X PUT "$SERVER_URL/api/submissions/$SUBMISSION_ID/grade" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TEACHER_TOKEN" \
  -d "{\"grade\":${GRADE_VALUE},\"feedback\":\"${FEEDBACK_TEXT}\"}")
GRADE_CHECK=$(echo "$GRADE_RESP" | json_get grade)
assert_eq "$GRADE_CHECK" "$GRADE_VALUE" "教师评分 (grade=${GRADE_VALUE})"

# ---------- [3/6] 触发 tsx watch 重启 ----------
printf "${BOLD}[3/6] 触发 tsx watch 重启${NC}\n"
trigger_restart
printf "  ${YELLOW}...${NC}  已修改 index.ts restart-marker，等待 tsx watch 检测\n"

# ---------- [4/6] 等待服务器重启 ----------
printf "${BOLD}[4/6] 等待服务器重启${NC}\n"

# 检测重启确实发生：tsx watch 重启进程时会短暂断开连接
restart_confirmed=false
for i in $(seq 1 10); do
  sleep 1
  if ! curl -sf "$SERVER_URL/health" >/dev/null 2>&1; then
    printf "  ${YELLOW}...${NC}  检测到服务器重启中（连接断开）\n"
    restart_confirmed=true
    break
  fi
done

if [ "$restart_confirmed" = true ]; then
  if wait_server 15; then
    printf "  ${GREEN}OK${NC}    服务器已重启就绪（检测到重启过程）\n"
  else
    printf "  ${RED}FAIL${NC}  服务器重启后未在 15 秒内就绪\n"
    cleanup_marker
    exit 1
  fi
else
  # tsx watch 重启太快，没检测到不可用窗口
  printf "  ${YELLOW}...${NC}  未检测到不可用窗口（重启可能较快），继续验证\n"
  if wait_server 5; then
    printf "  ${GREEN}OK${NC}    服务器就绪\n"
  else
    printf "  ${RED}FAIL${NC}  服务器未就绪\n"
    cleanup_marker
    exit 1
  fi
fi

# ---------- [5/6] 验证数据恢复 ----------
printf "${BOLD}[5/6] 验证数据恢复${NC}\n"

# 验证 1: 教师重新登录（users.json 恢复）
NEW_TEACHER_TOKEN=$(curl -s -X POST "$SERVER_URL/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"username":"teacher","password":"123456"}' | json_get token)
assert_not_empty "$NEW_TEACHER_TOKEN" "重启后教师登录（users.json 恢复）"

# 验证 2: 作业标题一致（assignments.json 恢复）
RECOVERED_TITLE=$(curl -s "$SERVER_URL/api/assignments/$ASSIGN_ID" \
  -H "Authorization: Bearer $NEW_TEACHER_TOKEN" | json_get title)
assert_eq "$RECOVERED_TITLE" "$ASSIGN_TITLE" "作业恢复（assignments.json）title 一致"

# 验证 2b: created_at 一致（证明数据从文件恢复而非内存重建）
RECOVERED_CREATED_AT=$(curl -s "$SERVER_URL/api/assignments/$ASSIGN_ID" \
  -H "Authorization: Bearer $NEW_TEACHER_TOKEN" | json_get created_at)
assert_eq "$RECOVERED_CREATED_AT" "$ASSIGN_CREATED_AT" "created_at 一致（数据从文件恢复，非内存重建）"

# 验证 3: 提交内容一致（submissions.json 恢复）
RECOVERED_CONTENT=$(curl -s "$SERVER_URL/api/assignments/$ASSIGN_ID/submissions" \
  -H "Authorization: Bearer $NEW_TEACHER_TOKEN" | json_get_at 0 content)
assert_eq "$RECOVERED_CONTENT" "$SUBMIT_CONTENT" "提交恢复（submissions.json）content 一致"

# 验证 4: 评分一致
RECOVERED_GRADE=$(curl -s "$SERVER_URL/api/assignments/$ASSIGN_ID/submissions" \
  -H "Authorization: Bearer $NEW_TEACHER_TOKEN" | json_get_at 0 grade)
assert_eq "$RECOVERED_GRADE" "$GRADE_VALUE" "评分恢复 grade 一致"

# 验证 5: 反馈一致
RECOVERED_FEEDBACK=$(curl -s "$SERVER_URL/api/assignments/$ASSIGN_ID/submissions" \
  -H "Authorization: Bearer $NEW_TEACHER_TOKEN" | json_get_at 0 feedback)
assert_eq "$RECOVERED_FEEDBACK" "$FEEDBACK_TEXT" "反馈恢复 feedback 一致"

# 验证 6: 学生视角只看到自己的提交
NEW_STUDENT_TOKEN=$(curl -s -X POST "$SERVER_URL/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"username":"student","password":"123456"}' | json_get token)
STUDENT_SUB_COUNT=$(curl -s "$SERVER_URL/api/assignments/$ASSIGN_ID/submissions" \
  -H "Authorization: Bearer $NEW_STUDENT_TOKEN" | json_len)
assert_eq "$STUDENT_SUB_COUNT" "1" "学生视角提交数量（权限隔离正常）"

# ---------- [6/6] 清理与报告 ----------
printf "${BOLD}[6/6] 清理${NC}\n"
cleanup_marker
printf "  ${GREEN}OK${NC}    已清理 restart-marker\n"

echo ""
printf "${BOLD}==========================================\n"
printf " 验证结果\n"
printf "==========================================${NC}\n"
printf "  通过: ${GREEN}${pass}${NC}\n"
printf "  状态: ${GREEN}ALL PASS${NC} — 重启后数据完整恢复\n"
printf "==========================================\n"
echo ""

exit 0
