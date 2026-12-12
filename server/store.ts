import fs from 'node:fs';
import path from 'node:path';
import type { StoredLeaderboardRecord } from './verifier.ts';

const DEFAULT_DATA_PATH = process.env.TOWER_DATA
  ? path.resolve(process.env.TOWER_DATA, 'leaderboard.json')
  : path.resolve(process.cwd(), 'server', 'data', 'leaderboard.json');

export function loadPersistedRecords(filePath = DEFAULT_DATA_PATH): StoredLeaderboardRecord[] {
  try {
    if (!fs.existsSync(filePath)) return [];
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as StoredLeaderboardRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePersistedRecords(
  records: StoredLeaderboardRecord[],
  filePath = DEFAULT_DATA_PATH
): void {
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(records, null, 2), 'utf8');
  } catch (err) {
    console.error('[LeaderboardStore] Failed to persist records:', err);
  }
}
