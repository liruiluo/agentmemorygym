#!/usr/bin/env python3
"""Render the English research page and all its data without a client fetch."""
import argparse
import hashlib
import json
import re
from html import escape as e
from pathlib import Path
from research_data import load, stats

ROOT = Path(__file__).resolve().parents[1]


def table(section, caption):
    rows = []
    for row in section['rows']:
        cells = ''.join(f'<td>{v:.1f}</td>' for v in row[1:])
        kind = ' class="trained"' if row[0] == 'CAMG-RL' else ''
        rows.append(f'<tr{kind}><th scope="row">{e(row[0])}</th>{cells}</tr>')
    head = ''.join(f'<th scope="col">{e(c)}</th>' for c in section['columns'])
    return (f'<div class="table-scroll" role="region" aria-label="{e(caption)}" tabindex="0">'
            f'<table><caption>{e(caption)}</caption><thead><tr>{head}</tr></thead>'
            f'<tbody>{"".join(rows)}</tbody></table></div>')


def track(v, maximum):
    return (f'<div class="bar-track" aria-hidden="true">'
            f'<span style="width:{100*abs(v)/maximum:.4f}%"></span></div>')


def bars(rows, maximum=60, unit='%'):
    output = []
    for name, *scores in rows:
        val = scores[-1]
        colour = 'blue' if 'CAMG' in name else 'gray'
        values = e(json.dumps(scores, separators=(',', ':')))
        output.append(f'<div class="bar-row {colour}" data-scores="{values}" role="listitem">'
                      f'<span class="bar-name">{e(name)}</span>{track(val, maximum)}'
                      f'<strong>{val:.1f}{unit}</strong></div>')
    return '<div class="bar-chart" role="list">' + ''.join(output) + '</div>'


def pairs(labels, series, maximum, decimal=1):
    output = []
    for i, label in enumerate(labels):
        output.append(f'<div class="pair-group"><h4>{e(label)}</h4>')
        for name, values, color in series:
            v = values[i]
            output.append(f'<div class="pair-row {color}"><span>{e(name)}</span>{track(v,maximum)}'
                          f'<strong>{v:.{decimal}f}</strong></div>')
        output.append('</div>')
    return '<div class="pair-chart">' + ''.join(output) + '</div>'


def intervention(experiment):
    rows = []
    for name, blank, shuffled, _ in experiment['rows']:
        rows.append(f'<div class="delta-group"><h4>{e(name)}</h4>')
        for v, kind, label in [(blank, 'blank', 'Empty'), (shuffled, 'shuffle', 'Shuffled')]:
            rows.append(f'<div class="delta-row {kind}"><span class="sr">{label} </span>'
                        f'{track(v,30)}<strong>−{abs(v):.1f}</strong></div>')
        rows.append('</div>')
    return ''.join(rows)


def checkpoint(case):
    lines = []
    for line in case['note'].splitlines():
        label, sep, value = line.partition(':')
        text = f'<b>{e(label)}:</b>{e(value)}' if sep else e(line)
        lines.append(f'<span>{text}</span>')
    return '\n'.join(lines)


def build():
    d = load(ROOT)
    raw = (ROOT / 'data/research.json').read_bytes()
    c, main = d['case'], d['main']
    transfer, prior = d['transfer']['rows'], d['prior']['rows']
    external = {row[0]: row[1:] for row in d['external']['rows']}
    averages = sorted(main['rows'], key=lambda r: r[-1], reverse=True)
    actions = d['acquisition']['camg']
    scores = {row[0]: row[-1] for row in main['rows']}
    read = next(r for r in prior if r[0] == 'Retrieve')
    values = {
        **stats(d),
        'TOOL_GAP': f"{scores['CAMG-RL']-scores['AgeMem']:.1f}",
        'TOOL_AVG': f"{scores['AgeMem']:.1f}",
        'READ_NLL': f'{read[1]:.2f}', 'TOOL_NLL': f'{read[2]:.2f}',
        'DATA_HASH': hashlib.sha256(raw).hexdigest(),
        'TITLE': e(d['project']), 'SUBTITLE': e(d['subtitle']),
        'VENUE': 'ICLR 2027',
        'OPENREVIEW': 'https://openreview.net/forum?id=wc1mFO47j4',
        'BIBTEX': e((ROOT / 'assets/camp.bib').read_text(encoding='utf-8').strip()),
        'PAPER': e(d['paper_url']), 'CODE': e(d['code_url']), 'ORG': e(d['affiliation']),
        'AUTHORS': ' <span aria-hidden="true">·</span> '.join(f'<b>{e(a)}</b>' for a in d['authors']),
        'EARLY': f'{actions[0]:.1f}', 'LATE': f'{actions[1]:.1f}',
        'MAIN_CHART': bars(averages, maximum=100),
        'MAIN_TABLE': table(main, 'Task success (%)'),
        'PRIOR_CHART': pairs([r[0] for r in prior], [
            ('Bash file operations', [r[1] for r in prior], 'blue'),
            ('AgeMem tools', [r[2] for r in prior], 'gray')], 1.5, 2),
        'TRANSFER_CHART': pairs(['Claude Code file tools', 'AgeMem memory tools'], [
            ('Before training', [transfer[0][-1], transfer[2][-1]], 'gray'),
            ('Learned memory', [transfer[1][-1], transfer[3][-1]], 'blue')], 30),
        'CONTEXT_CHART': bars(d['long_context']['rows']),
        'INTERVENTION_CHART': intervention(d['intervention']),
        'CASE_NOTE': checkpoint(c),
        'CASE_FILE': e(c['file']),
        'CASE_COMMANDS': '\n'.join(f'<span><b>$</b> {e(line)}</span>' for line in c['commands']),
        'CASE_EDIT': c['edit_round'], 'CASE_WRITE': c['write_round'],
        'CASE_READ': c['read_round'], 'CASE_END': c['terminal_round'],
    }
    for i, key in enumerate(['EXTERNAL_SWE_CHART', 'EXTERNAL_MLE_CHART']):
        values[key] = pairs(['4B', '9B'], [
            ('Base model', [external['Qwen3.5-4B'][i], external['Qwen3.5-9B'][i]], 'gray'),
            ('CAMG-RL', [external['CAMG-RL-4B'][i], external['CAMG-RL-9B'][i]], 'blue')], 30)
    template = (ROOT / 'scripts/site.template.html').read_text()
    for key, value in values.items():
        template = template.replace('{{' + key + '}}', str(value))
    unknown = re.findall(r'\{\{.*?\}\}', template)
    if unknown:
        raise ValueError(unknown)
    return template


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--check', action='store_true')
    args = ap.parse_args()
    content = build()
    target = ROOT / 'index.html'
    if args.check:
        if not target.exists() or target.read_text() != content:
            raise SystemExit('index.html is stale; run scripts/build_website.py')
        print('Generated website is current.')
    else:
        target.write_text(content)
        print('Built index.html')
