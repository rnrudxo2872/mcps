export interface Commit {
    hash: string;
    author: string;
    email: string;
    date: string;
    message: string;
}

export interface FileDiff {
    filename: string;
    additions: number;
    deletions: number;
    diff: string;
}

export interface CommitDetail extends Commit {
    files: FileDiff[];
    fullDiff: string;
}
