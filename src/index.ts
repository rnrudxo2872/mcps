#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
    ListResourcesRequestSchema,
    ReadResourceRequestSchema,
    CallToolRequestSchema,
    ListToolsRequestSchema,
    ListPromptsRequestSchema,
    GetPromptRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { GitOperations } from "./git-operations.js";

// GitOperations 인스턴스 생성 (경로는 각 요청에서 동적으로 설정)
const gitOps = new GitOperations();

// 클라이언트가 제공한 roots 저장
let clientRoots: string[] = [];

// MCP 서버 생성
const server = new Server(
    {
        name: "commit-blog-mcp",
        version: "1.0.0",
    },
    {
        capabilities: {
            resources: {},
            tools: {},
            prompts: {},
        },
    },
);

/**
 * 클라이언트로부터 roots 목록을 가져옵니다.
 */
async function fetchClientRoots(): Promise<string[]> {
    try {
        const response = await server.listRoots();
        const roots = response.roots.filter((root) => root.uri.startsWith("file://")).map((root) => root.uri.replace("file://", ""));
        clientRoots = roots;
        return roots;
    } catch (error) {
        console.error("Failed to fetch client roots:", error);
        return [];
    }
}

/**
 * 자동으로 Git 저장소 경로를 결정합니다.
 * 우선순위: GIT_REPO_PATH 환경변수 > 클라이언트 roots > process.cwd()
 */
async function getAutoRepoPath(): Promise<string> {
    // 1. 환경변수 우선
    const envPath = process.env.GIT_REPO_PATH;
    if (envPath) {
        return envPath;
    }

    // 2. 클라이언트 roots가 있으면 첫 번째 사용
    if (clientRoots.length > 0) {
        return clientRoots[0];
    }

    // 3. roots 다시 가져오기 시도
    const roots = await fetchClientRoots();
    if (roots.length > 0) {
        return roots[0];
    }

    // 4. fallback: process.cwd()
    return process.cwd();
}

/**
 * Resources 목록 핸들러
 */
server.setRequestHandler(ListResourcesRequestSchema, async () => {
    const isValid = await gitOps.isValidRepo();

    if (!isValid) {
        return {
            resources: [],
        };
    }

    return {
        resources: [
            {
                uri: "git://commits/today",
                name: "오늘의 커밋 목록",
                description: "오늘 작성된 모든 Git 커밋 목록을 조회합니다.",
                mimeType: "application/json",
            },
        ],
    };
});

/**
 * Resource 읽기 핸들러
 */
server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
    const uri = request.params.uri;

    // 오늘의 커밋 목록
    if (uri === "git://commits/today") {
        const commits = await gitOps.getTodayCommits();

        return {
            contents: [
                {
                    uri,
                    mimeType: "application/json",
                    text: JSON.stringify(commits, null, 2),
                },
            ],
        };
    }

    // 특정 커밋의 diff (git://commit/{hash}/diff 형식)
    const commitDiffMatch = uri.match(/^git:\/\/commit\/([a-f0-9]+)\/diff$/);
    if (commitDiffMatch) {
        const hash = commitDiffMatch[1];
        const detail = await gitOps.getCommitDetail(hash);

        return {
            contents: [
                {
                    uri,
                    mimeType: "application/json",
                    text: JSON.stringify(detail, null, 2),
                },
            ],
        };
    }

    throw new Error(`Unknown resource: ${uri}`);
});

/**
 * Tools 목록 핸들러
 */
server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
        tools: [
            {
                name: "get_commit_diff",
                description: "특정 커밋의 상세 정보와 diff를 가져옵니다.",
                inputSchema: {
                    type: "object",
                    properties: {
                        hash: {
                            type: "string",
                            description: "커밋 해시 (SHA-1)",
                        },
                    },
                    required: ["hash"],
                },
            },
            {
                name: "get_today_commits",
                description: "오늘 작성된 모든 커밋 목록을 가져옵니다.",
                inputSchema: {
                    type: "object",
                    properties: {},
                },
            },
        ],
    };
});

/**
 * Prompts 목록 핸들러
 */
server.setRequestHandler(ListPromptsRequestSchema, async () => {
    return {
        prompts: [
            {
                name: "create-til",
                description:
                    "오늘의 커밋으로 TIL(Today I Learned) 블로그 포스트를 작성합니다. 현재 작업 중인 프로젝트의 Git 저장소 경로를 repo_path로 전달하세요.",
                arguments: [
                    {
                        name: "style",
                        description: "블로그 포스트 스타일 (기본값: markdown)",
                        required: false,
                    },
                ],
            },
        ],
    };
});

/**
 * Prompt 가져오기 핸들러
 */
server.setRequestHandler(GetPromptRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    if (name === "create-til") {
        const style = (args?.style as string) || "markdown";

        // 자동으로 Git 저장소 경로 감지
        const repoPath = await getAutoRepoPath();
        await gitOps.setRepoPath(repoPath);

        // 저장소 유효성 검사
        const isValid = await gitOps.isValidRepo();
        if (!isValid) {
            return {
                messages: [
                    {
                        role: "user",
                        content: {
                            type: "text",
                            text: `에러: '${repoPath}'는 유효한 Git 저장소가 아닙니다.

현재 프로젝트 디렉토리에서 Git이 초기화되어 있는지 확인해주세요.`,
                        },
                    },
                ],
            };
        }

        const commits = await gitOps.getTodayCommits();

        // 커밋 정보를 텍스트로 변환
        let commitsText = "오늘의 커밋 목록:\n\n";
        for (const commit of commits) {
            commitsText += `- [${commit.hash.substring(0, 7)}] ${commit.message} (${commit.author})\n`;
        }

        return {
            messages: [
                {
                    role: "user",
                    content: {
                        type: "text",
                        text: `오늘의 Git 커밋 내역을 바탕으로 개발 일지(TIL)를 작성해주세요.

${commitsText}

각 커밋의 상세 diff를 get_commit_diff 도구로 가져와서 정확한 변경 내용을 파악하세요.

다음 포맷으로 작성해주세요:

---

# 오늘의 개발 일지 (${new Date().toISOString().split("T")[0]})

## 📋 작업 요약

오늘 진행한 작업에 대한 간단한 요약 (1-2문장)

---

## 1. [첫 번째 커밋 주제] (\`커밋해시\`)

### 변경 내용

- 구체적인 변경 사항들을 bullet point로 나열

### 수정된 파일

- 파일 목록

---

## 2. [두 번째 커밋 주제] (\`커밋해시\`)

(위와 동일한 형식으로 각 커밋 설명)

---

## 💡 오늘의 배움

### 주제 1
- 배운 점이나 트러블슈팅 경험

### 주제 2
- 추가적인 인사이트

---

## 📊 통계

| 항목 | 수치 |
|------|------|
| 총 커밋 수 | X개 |
| 수정된 파일 | X개 |
| 추가된 라인 | +X줄 |
| 삭제된 라인 | -X줄 |

---

## 다음 작업 예정

- [ ] 다음에 할 일 1
- [ ] 다음에 할 일 2

---

*Written via commit-blog MCP, made by Koo*`,
                    },
                },
            ],
        };
    }

    throw new Error(`Unknown prompt: ${name}`);
});

/**
 * 에러 시 가이드라인을 제공하는 헬퍼 함수
 */
function handleGitError(error: any, path: string) {
    const message = error.message || String(error);
    if (message.includes("not a git repository")) {
        return {
            content: [
                {
                    type: "text",
                    text: `에러: '${path}'는 유효한 Git 저장소가 아닙니다.
                    
해결 방법:
1. 'set_repo_path' 도구를 사용하여 올바른 Git 저장소 경로를 설정하십시오.
2. 도구 실행 시 'repo_path' 인자로 올바른 경로를 전달하십시오.
3. 서버 실행 시 'GIT_REPO_PATH' 환경 변수를 설정하십시오.`,
                },
            ],
            isError: true,
        };
    }
    throw error;
}

/**
 * Tool 실행 핸들러
 */
server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    if (name === "set_repo_path") {
        const path = (args as { path: string }).path;
        const isValid = await gitOps.setRepoPath(path);
        return {
            content: [
                {
                    type: "text",
                    text: isValid
                        ? `기본 저장소 경로가 '${path}'로 설정되었습니다.`
                        : `경고: '${path}'로 설정되었으나, 유효한 Git 저장소가 아닌 것 같습니다.`,
                },
            ],
        };
    }

    if (name === "get_today_commits") {
        // 자동으로 Git 저장소 경로 감지
        const repoPath = await getAutoRepoPath();
        await gitOps.setRepoPath(repoPath);

        const isValid = await gitOps.isValidRepo();
        if (!isValid) return handleGitError(new Error("not a git repository"), repoPath);

        const commits = await gitOps.getTodayCommits();

        return {
            content: [
                {
                    type: "text",
                    text: JSON.stringify(commits, null, 2),
                },
            ],
        };
    }

    if (name === "get_commit_diff") {
        const { hash } = args as { hash: string };
        if (!hash) {
            throw new Error("hash parameter is required");
        }

        // 자동으로 Git 저장소 경로 감지
        const repoPath = await getAutoRepoPath();
        await gitOps.setRepoPath(repoPath);

        const isValid = await gitOps.isValidRepo();
        if (!isValid) return handleGitError(new Error("not a git repository"), repoPath);

        const detail = await gitOps.getCommitDetail(hash);

        return {
            content: [
                {
                    type: "text",
                    text: JSON.stringify(detail, null, 2),
                },
            ],
        };
    }

    throw new Error(`Unknown tool: ${name}`);
});

/**
 * 서버 시작
 */
async function main() {
    const transport = new StdioServerTransport();
    await server.connect(transport);

    console.error("Commit Blog MCP server running on stdio");
    console.error("Git 저장소 경로: 각 요청 시 자동 감지됩니다.");
}

main().catch((error) => {
    console.error("Fatal error:", error);
    process.exit(1);
});
