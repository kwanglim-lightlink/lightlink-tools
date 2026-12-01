<img src="assets/icon.png" alt="Lightlink" width="64">

# Lightlink Work

[Lightlink Work](https://work.lightlink.kr)의 MCP 서버로 티켓·팀 목표·첨부를 조회하고, 티켓 생성·수정·결과 댓글·계층·선행관계를 관리합니다.

## 설치

[마켓플레이스 등록](../../README.md#설치) 후 사용하는 클라이언트에서 설치합니다.

```sh
claude plugin install lightlink-work@lightlink
```

```sh
codex plugin add lightlink-work@lightlink
```

Antigravity에서는 [저장소 안내](../../README.md#google-antigravity)에 따라 `.agents/plugins.json`을 연결하거나 `plugins/lightlink-work`를 `~/.gemini/config/plugins/lightlink-work`에 배치합니다.

## 계정 연결

Work의 **내 계정 → MCP 연결**에서 개인 토큰을 발급합니다. 조회만 필요하면 읽기 전용, 티켓·댓글 작성까지 필요하면 읽기·쓰기 권한을 선택합니다. 토큰은 한 번만 표시됩니다.

토큰을 클라이언트 실행 환경의 `LIGHTLINK_WORK_TOKEN`에 설정합니다. PowerShell 7에서는 현재 터미널 세션에 숨김 입력으로 설정할 수 있습니다.

```powershell
$env:LIGHTLINK_WORK_TOKEN = Read-Host 'Lightlink Work MCP token' -MaskInput
```

Bash에서는 다음과 같이 설정합니다.

```bash
read -rsp 'Lightlink Work MCP token: ' LIGHTLINK_WORK_TOKEN
export LIGHTLINK_WORK_TOKEN
echo
```

같은 환경에서 `claude`, `codex` 또는 Antigravity를 실행하고 연결을 확인합니다(`claude`/`codex`는 새 세션의 `/mcp`, Antigravity는 **Additional Options (...) > MCP Servers**). 데스크톱 앱도 해당 환경 변수를 상속하도록 실행해야 합니다. 토큰을 대화·명령 기록·Git에 남기지 않습니다. 만료·폐기된 토큰은 새로 발급하고 클라이언트를 다시 시작합니다.

서버 주소는 `https://work.lightlink.kr/mcp`입니다. 별도 MCP 프로세스나 OAuth 로그인은 필요하지 않습니다. Claude Code와 Antigravity는 매니페스트의 `headers` 환경 변수 치환으로, Codex는 `bearer_token_env_var`로 같은 토큰을 읽습니다.

## 사용

자연어로 Work 업무를 요청하거나 스킬을 직접 호출합니다.

- Claude Code: `/lightlink-work:lightlink-work`
- Codex: `$lightlink-work`
- Antigravity: 자연어 요청 또는 `@lightlink-work` 멘션

읽기 전용 연결에는 조회 도구만 제공됩니다. 쓰기는 사용자가 요청한 범위에서 수행하며, 버전 충돌과 중복 재시도는 공통 스킬의 규칙을 따릅니다. 티켓 삭제·첨부 업로드·목표 배정·관리 기능은 MCP v1에서 제공하지 않습니다.

도구 계약은 [Work MCP 문서](https://github.com/kwanglim-lightlink/lightlink-work/blob/main/docs/mcp.md)와 연결 후 제공되는 `tools/list`를 기준으로 합니다.
