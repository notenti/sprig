#!/usr/bin/env python3
"""Writes src/app/sprig/GrowthStandardsData.kt from the iOS app's generated WHO table
(Shared/GrowthStandardsData.swift, made by tools/generate_growth_standards.py). Run from android/."""
import re

src = open('../Shared/GrowthStandardsData.swift').read()
blocks = re.findall(r'Key\(sex: \.(\w+), metric: \.(\w+)\): \[(.*?)\]', src, re.S)
out = ['package app.sprig', '',
       '// Generated from Shared/GrowthStandardsData.swift (WHO Child Growth Standards, 0–24 months, as published',
       '// by the CDC). Columns: L, M, S for months 0…24. Do not edit by hand: regenerate from the Swift file.',
       '', 'internal val growthTable: Map<String, Array<DoubleArray>> = mapOf(']
for sex, metric, body in blocks:
    out.append(f'    "{sex}-{metric}" to arrayOf(')
    for l, m, s in re.findall(r'LMS\(([-\d.]+), ([-\d.]+), ([-\d.]+)\)', body):
        f = lambda v: v if '.' in v else v + '.0'
        out.append(f'        doubleArrayOf({f(l)}, {f(m)}, {f(s)}),')
    out.append('    ),')
out.append(')')
open('src/app/sprig/GrowthStandardsData.kt', 'w').write('\n'.join(out) + '\n')
