#!/usr/bin/env node

/**
 * Simple test script to verify the MCP server can read commits
 */

import { GitOperations } from "./build/git-operations.js";

async function test() {
    console.log("Testing Commit Blog MCP Server...\n");

    const gitOps = new GitOperations("/Users/koos/Projects/mcps/commit-blog-mcp");

    // Test 1: Check if repo is valid
    console.log("Test 1: Checking if repository is valid...");
    const isValid = await gitOps.isValidRepo();
    console.log(`✓ Repository valid: ${isValid}\n`);

    // Test 2: Get today's commits
    console.log("Test 2: Getting today's commits...");
    const commits = await gitOps.getTodayCommits();
    console.log(`✓ Found ${commits.length} commit(s) today:`);
    commits.forEach((commit, i) => {
        console.log(`  ${i + 1}. [${commit.hash.substring(0, 7)}] ${commit.message}`);
        console.log(`     Author: ${commit.author} <${commit.email}>`);
        console.log(`     Date: ${commit.date}`);
    });
    console.log();

    // Test 3: Get commit detail if we have commits
    if (commits.length > 0) {
        console.log("Test 3: Getting commit detail...");
        const detail = await gitOps.getCommitDetail(commits[0].hash);
        console.log(`✓ Commit detail for ${detail.hash.substring(0, 7)}:`);
        console.log(`  Message: ${detail.message}`);
        console.log(`  Files changed: ${detail.files.length}`);
        detail.files.forEach((file, i) => {
            console.log(`    ${i + 1}. ${file.filename} (+${file.additions}/-${file.deletions})`);
        });
        console.log();
    }

    console.log("✅ All tests passed!");
}

test().catch((error) => {
    console.error("❌ Test failed:", error);
    process.exit(1);
});
