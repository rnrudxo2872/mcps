import { simpleGit, SimpleGit, LogResult } from "simple-git";
import { Commit, CommitDetail, FileDiff } from "./types.js";

export class GitOperations {
    private git: SimpleGit;
    private repoPath: string;

    constructor(repoPath?: string) {
        this.repoPath = repoPath || "";
        this.git = simpleGit(repoPath || process.cwd());
    }

    /**
     * 저장소 경로를 변경합니다.
     */
    async setRepoPath(repoPath: string): Promise<boolean> {
        this.repoPath = repoPath;
        this.git = simpleGit(repoPath);
        return await this.isValidRepo();
    }

    /**
     * 오늘의 커밋 목록을 가져옵니다.
     */
    async getTodayCommits(): Promise<Commit[]> {
        try {
            // 오늘 00:00부터의 커밋 가져오기
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const todayISO = today.toISOString();

            const log: LogResult = await this.git.log({
                "--since": todayISO,
                "--all": null, // 모든 브랜치 포함
            });

            return log.all.map((commit) => ({
                hash: commit.hash,
                author: commit.author_name,
                email: commit.author_email,
                date: commit.date,
                message: commit.message,
            }));
        } catch (error) {
            console.error("Error getting today commits:", error);
            throw error;
        }
    }

    /**
     * 특정 커밋의 상세 정보와 diff를 가져옵니다.
     */
    async getCommitDetail(hash: string): Promise<CommitDetail> {
        try {
            // 커밋 기본 정보 가져오기
            const log: LogResult = await this.git.log(["-1", hash]);
            if (log.all.length === 0) {
                throw new Error(`Commit not found: ${hash}`);
            }

            const commit = log.all[0];

            // git show로 전체 diff 가져오기
            const fullDiff = await this.git.show([hash]);

            // git diff-tree로 파일 목록과 변경사항 통계 가져오기
            const diffTree = await this.git.raw(["diff-tree", "--no-commit-id", "--numstat", "-r", hash]);

            // 각 파일별 diff 정보 파싱
            const files: FileDiff[] = [];
            const lines = diffTree
                .trim()
                .split("\n")
                .filter((line) => line.length > 0);

            for (const line of lines) {
                const parts = line.split("\t");
                if (parts.length >= 3) {
                    const additions = parseInt(parts[0]) || 0;
                    const deletions = parseInt(parts[1]) || 0;
                    const filename = parts[2];

                    // 각 파일의 diff 가져오기
                    let fileDiff = "";
                    try {
                        fileDiff = await this.git.show([hash, "--", filename]);
                    } catch (e) {
                        // 바이너리 파일 등 diff를 가져올 수 없는 경우
                        fileDiff = `[Binary file or diff unavailable for ${filename}]`;
                    }

                    files.push({
                        filename,
                        additions,
                        deletions,
                        diff: fileDiff,
                    });
                }
            }

            return {
                hash: commit.hash,
                author: commit.author_name,
                email: commit.author_email,
                date: commit.date,
                message: commit.message,
                files,
                fullDiff,
            };
        } catch (error) {
            console.error(`Error getting commit detail for ${hash}:`, error);
            throw error;
        }
    }

    /**
     * Git 저장소가 유효한지 확인합니다.
     */
    async isValidRepo(): Promise<boolean> {
        try {
            await this.git.status();
            return true;
        } catch (error) {
            return false;
        }
    }

    /**
     * 현재 저장소 경로를 반환합니다.
     */
    getRepoPath(): string {
        return this.repoPath;
    }
}
