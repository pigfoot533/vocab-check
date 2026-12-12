cd "$(dirname "$0")"; fuser -k 8791/tcp >/dev/null 2>&1
(PROD=1 WORDS=$PWD/words-752.json COURSE=アドバンスド COURSE_WORDS=$PWD/words-advanced-l8.json ME=teacher@example.com NAME=笹川 node gasmock.js > gas.log 2>&1 &); sleep 1.5
timeout 60 node api-l8.js 2>&1 | tail -8
fuser -k 8791/tcp >/dev/null 2>&1; exit 0
