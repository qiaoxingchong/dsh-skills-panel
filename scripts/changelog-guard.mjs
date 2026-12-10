#!/usr/bin/env node
/**
 * CHANGELOG 守卫：`feat:` / `fix:` 开头的提交必须同时改动 CHANGELOG.md。
 *
 * 这条规则以前只活在人的记忆里——2026-12 的评审就在同一个范围里逮到一条 `fix:` 提交
 * 没进变更记录，而 CHANGELOG 声明自己按 Keep a Changelog 走。机械类规则写成检查，
 * 判断类才留给人。
 *
 * 用法：node scripts/changelog-guard.mjs [<range>]（默认 HEAD~1..HEAD）
 *   range 接受 `A..B` 或 `A...B`；三段式按 `A..B` 处理，也就是只看 B 这一侧的新提交。
 */
import { execFileSync } from 'node:child_process'

const SUBJECT = /^(feat|fix)(\(.+\))?!?:/u
const RECORD = 'CHANGELOG.md'

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim()
}

function commitsIn(range) {
  const clean = range.replace('...', '..')
  let out = ''
  try {
    out = git(['log', '--no-merges', '--format=%H%x09%s', clean])
  } catch (error) {
    // 浅克隆或空仓库：没有可比的区间时不要假装通过，也不要挡住构建。
    console.log(`changelog-guard: 跳过了 ${clean}（${String(error.stderr ?? error.message).trim().split('\n')[0]}）`)
    process.exit(0)
  }
  if (out === '') return []
  return out.split('\n').map((line) => {
    const [sha, ...rest] = line.split('\t')
    return { sha, subject: rest.join('\t') }
  })
}

function touched(sha) {
  const out = git(['show', '--name-only', '--format=', sha])
  return out.split('\n').map((one) => one.trim())
}

const range = process.argv[2] ?? 'HEAD~1..HEAD'
const commits = commitsIn(range)
const missing = []
let checked = 0
for (const commit of commits) {
  if (!SUBJECT.test(commit.subject)) continue
  checked += 1
  if (!touched(commit.sha).includes(RECORD)) missing.push(commit)
}

if (missing.length > 0) {
  console.error(`changelog-guard: ${missing.length} 个 feat/fix 提交没有改 ${RECORD}：`)
  for (const commit of missing) console.error(`  ${commit.sha.slice(0, 7)}  ${commit.subject}`)
  console.error('把这条改动写进 [Unreleased]（新增 / 变更 / 修复），或把它并进同一条提交。')
  process.exit(1)
}

console.log(`changelog-guard: ${range} 里 ${checked} 个 feat/fix 提交都带着 ${RECORD}`)
