# Commit Blog MCP

오늘의 Git 커밋 내역과 코드 Diff를 읽어서 TIL(Today I Learned) 블로그 포스트를 작성할 수 있도록 도와주는 MCP 서버입니다.

## 설치

```bash
cd commit-blog-mcp
npm install
npm run build
```

## 사용 방법

MCP 설정 파일을 수정합니다:

```json
{
    "mcpServers": {
        "commit-blog": {
            "command": "node",
            "args": ["/Users/koos/Projects/mcps/commit-blog-mcp/build/index.js"],
            "env": {
                "GIT_REPO_PATH": "/path/to/your/git/repo"
            }
        }
    }
}
```

> **참고**: `GIT_REPO_PATH`를 설정하지 않으면 현재 작업 디렉토리가 사용됩니다.

### 사용 예시

Claude Desktop에서 다음과 같이 요청하세요:

```
오늘 한 일로 TIL 작성해줘
```

Claude가 다음 리소스들을 활용하여 블로그 포스트를 생성합니다:

- `git://commits/today` - 오늘의 커밋 목록
- `git://commit/{hash}/diff` - 각 커밋의 상세 diff

## 제공하는 기능

### Resources

- **`git://commits/today`**: 오늘 작성된 모든 커밋 목록
    - 커밋 해시, 작성자, 날짜, 메시지 포함

### Tools

- **`get_today_commits`**: 오늘의 커밋 목록 가져오기
- **`get_commit_diff`**: 특정 커밋의 상세 diff 가져오기
    - 파라미터: `hash` (커밋 해시)

### Prompts

- **`create-til`**: TIL(Today I Learned) 작성 프롬프트
    - 오늘의 커밋 내역을 자동으로 가져와서 TIL 블로그 포스트를 작성합니다
    - 문서 마지막에 자동으로 "_made by Koo via commit-blog MCP_" 서명이 추가됩니다
    - 선택적 파라미터: `style` (기본값: markdown)

## 프롬프트 예시

### TIL 작성

```
오늘 한 일로 TIL(Today I Learned)을 작성해줘.
다음 형식으로 작성해:

1. 오늘 작업한 내용 요약
2. 주요 변경사항
3. 배운 점이나 트러블슈팅
4. 다음에 할 일
```

### 커밋 로그 분석

```
오늘의 커밋들을 분석해서:
- 어떤 기능을 개발했는지
- 어떤 버그를 수정했는지
- 코드 품질 개선 사항이 있는지
요약해줘
```

## 환경 변수

- `GIT_REPO_PATH`: Git 저장소 경로 (기본값: 현재 작업 디렉토리)

## 개발

### Watch 모드

```bash
npm run watch
```

### 빌드

```bash
npm run build
```

## 라이선스

MIT
