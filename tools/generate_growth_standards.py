"""Builds Shared/GrowthStandardsData.swift from the CDC's copies of the WHO growth tables.

Download the six "WHO ... Percentiles.csv" files (weight, length and head circumference for age,
boys and girls) from https://www.cdc.gov/growthcharts/who-data-files.htm into one folder, then:

    python3 tools/generate_growth_standards.py <folder> Shared/GrowthStandardsData.swift

It also recomputes the 5th and 95th percentiles from L, M and S and prints the largest error
against the published columns, as a check on both the data and the formula the app uses.
"""
import csv, sys, math, os
src, out = sys.argv[1], sys.argv[2]
files = {('girl','weight'):'WHO-Girls-Weight-for-age-Percentiles.csv',('boy','weight'):'WHO-Boys-Weight-for-age-Percentiles.csv',
         ('girl','length'):'WHO-Girls-Length-for-age-Percentiles.csv',('boy','length'):'WHO-Boys-Length-for-age-Percentiles.csv',
         ('girl','head'):'WHO-Girls-Head-Circumference-for-age-Percentiles.csv',('boy','head'):'WHO-Boys-Head-Circumference-for-age-Percentiles.csv'}
def z_of(p):  # inverse normal via bisection on erf
    lo,hi=-6,6
    for _ in range(100):
        mid=(lo+hi)/2
        if 0.5*(1+math.erf(mid/math.sqrt(2)))<p: lo=mid
        else: hi=mid
    return (lo+hi)/2
lines=["// Generated from the WHO Child Growth Standards (0–24 months), as published by the CDC:","// https://www.cdc.gov/growthcharts/who-data-files.htm  Columns: L, M, S for months 0…24.","// Do not edit by hand.","",
       "extension GrowthStandards {","    static let table: [Key: [LMS]] = ["]
maxerr=0
for (sex,metric),fn in files.items():
    rows=list(csv.reader(open(os.path.join(src,fn),encoding='utf-8-sig')))
    head,data=rows[0],rows[1:]
    assert head[:4]==['Month','L','M','S'],head
    assert [int(r[0]) for r in data]==list(range(25)),fn
    lines.append(f"        Key(sex: .{sex}, metric: .{metric}): [")
    for r in data:
        L,M,S=float(r[1]),float(r[2]),float(r[3])
        # check: recompute the 5th and 95th percentiles from LMS against the published columns
        for col,p in ((5,0.05),(11,0.95)):
            v=M*(1+L*S*z_of(p))**(1/L)
            maxerr=max(maxerr,abs(v-float(r[col]))/float(r[col]))
        lines.append(f"            LMS({r[1]}, {r[2]}, {r[3]}),")
    lines.append("        ],")
lines+=["    ]","}",""]
open(out,'w').write("\n".join(lines))
print("max relative error recomputing 5th/95th:",maxerr)
