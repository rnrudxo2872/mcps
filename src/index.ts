#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
    ListResourcesRequestSchema,
    ReadResourceRequestSchema,
    CallToolRequestSchema,
    ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { GitOperations } from "./git-operations.js";

// Git 저장소 경로 설정 (환경 변수 또는 현재 디렉토리)
const REPO_PATH = process.env.GIT_REPO_PATH || process.cwd();

// GitOperations 인스턴스 생성
const gitOps = new GitOperations(REPO_PATH);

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
        },
    },
);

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
 * Tool 실행 핸들러
 */
server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    if (name === "get_today_commits") {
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
        const hash = (args as { hash: string }).hash;
        if (!hash) {
            throw new Error("hash parameter is required");
        }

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
    // Git 저장소 유효성 검사
    const isValid = await gitOps.isValidRepo();

    if (!isValid) {
        console.error(`Warning: ${REPO_PATH} is not a valid Git repository`);
    } else {
        console.error(`Git repository: ${gitOps.getRepoPath()}`);
    }

    const transport = new StdioServerTransport();
    await server.connect(transport);

    console.error("Commit Blog MCP server running on stdio");
}

main().catch((error) => {
    console.error("Fatal error:", error);
    process.exit(1);
});
