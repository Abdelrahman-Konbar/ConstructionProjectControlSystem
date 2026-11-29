"""Summarize real human observations; technical pilots must never be mixed in."""
import csv
import json
import math
import statistics
import sys
from collections import Counter, defaultdict

if len(sys.argv) != 2:
    raise SystemExit('Usage: python scripts/ux-research/analyze.py observations.csv')
groups = defaultdict(list)
seen = set()
with open(sys.argv[1], encoding='utf-8-sig', newline='') as stream:
    for row in csv.DictReader(stream):
        if not row.get('session_id'):
            continue
        if row.get('mode') != 'human':
            raise SystemExit('Refusing non-human or unspecified records: keep technical pilot data separate.')
        if row.get('outcome') not in {'unassisted_success', 'assisted_success', 'failure', 'abandoned'}:
            raise SystemExit('Invalid or missing outcome for an attempted task.')
        if row.get('task_id') not in {'T01', 'T02', 'T03', 'T04', 'T05'}:
            raise SystemExit('Invalid task ID.')
        key = (row['session_id'], row['task_id'])
        if key in seen:
            raise SystemExit('Duplicate session/task; keep retries in moderator notes, not as separate participants.')
        seen.add(key)
        for field in ('elapsed_seconds', 'interaction_count', 'necessary_interactions', 'extra_interactions', 'validation_errors', 'navigation_errors', 'repeated_actions', 'blocking_errors', 'interventions', 'seq'):
            if row.get(field, '').strip():
                try:
                    value = float(row[field])
                except ValueError:
                    raise SystemExit(f'Invalid numeric value in {field}.')
                if not math.isfinite(value) or value < 0 or (field != 'elapsed_seconds' and not value.is_integer()) or (field == 'seq' and (value < 1 or value > 7)):
                    raise SystemExit(f'Out-of-range value in {field}.')
        groups[row['task_id']].append(row)

def numbers(rows, key):
    values = [float(row[key]) for row in rows if row.get(key, '').strip()]
    return {'n': len(values), 'missing': len(rows) - len(values), 'median': statistics.median(values) if values else None, 'total': sum(values) if values else None}

results = {}
for task, rows in sorted(groups.items()):
    counts = Counter(row['outcome'] for row in rows)
    successes = [row for row in rows if row['outcome'] in {'unassisted_success', 'assisted_success'}]
    results[task] = {'attempts': len(rows), 'outcomes': dict(counts), 'unassisted_success_rate': counts['unassisted_success'] / len(rows), 'assisted_success_rate': counts['assisted_success'] / len(rows), 'successful_time_seconds': numbers(successes, 'elapsed_seconds'), 'interactions': numbers(rows, 'interaction_count'), 'validation_errors': numbers(rows, 'validation_errors'), 'navigation_errors': numbers(rows, 'navigation_errors'), 'repeated_actions': numbers(rows, 'repeated_actions'), 'blocking_errors': numbers(rows, 'blocking_errors'), 'seq': numbers(rows, 'seq')}
print(json.dumps(results, ensure_ascii=False, indent=2))
