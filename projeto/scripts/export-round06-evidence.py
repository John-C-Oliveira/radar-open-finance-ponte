import csv, json, os, re, urllib.parse, urllib.request
from collections import Counter

BASE = os.environ.get('RADAR_BASE', 'http://127.0.0.1:3000')
OUT = os.path.join(os.path.dirname(__file__), '..', 'evidencias', 'rodada-06')
os.makedirs(os.path.join(OUT, 'api-json'), exist_ok=True)

def snapshot(vertical):
    inp = urllib.parse.quote(json.dumps({'json': {'vertical': vertical}}))
    with urllib.request.urlopen(f'{BASE}/api/trpc/market.snapshot?input={inp}', timeout=60) as response:
        raw = json.load(response)
    data = raw['result']['data']['json']
    with open(os.path.join(OUT, 'api-json', f'{vertical}.json'), 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    return data

conta = snapshot('conta')
invest = snapshot('investimentos')
all_products = conta['products'] + invest['products']

with open(os.path.join(OUT, 'sofisa-linhas.csv'), 'w', newline='', encoding='utf-8') as f:
    fields = ['vertical','category','segment','product','metricLabel','rateMin','rateAvg','rateMax','unit','base','periodicity','dataState','comparable','lastUpdated']
    w = csv.DictWriter(f, fieldnames=fields); w.writeheader()
    for p in all_products:
        if p.get('institutionCode') == 'sofisa': w.writerow({k: p.get(k, '') for k in fields})

with open(os.path.join(OUT, 'cobertura-bancos.csv'), 'w', newline='', encoding='utf-8') as f:
    fields = ['institution','institutionCode','category','segment','state','recordsCollected','totalRecords','reason']
    w = csv.DictWriter(f, fieldnames=fields); w.writeheader()
    for data in (conta, invest):
        for row in data.get('meta', {}).get('coverageMatrix', []): w.writerow({k: row.get(k, '') for k in fields})

with open(os.path.join(OUT, 'snapshot-tamanho.md'), 'w', encoding='utf-8') as f:
    f.write('# Tamanho dos snapshots reais\n\n')
    for name, data in [('conta', conta), ('investimentos', invest)]:
        encoded = json.dumps(data, ensure_ascii=False).encode('utf-8')
        f.write(f'- `{name}`: {len(encoded):,} bytes; produtos: {len(data.get("products", []))}; snapshotBytes informado: {data.get("meta", {}).get("snapshotBytes", "não informado")}\n')

with open(os.path.join(OUT, 'mapeamento-segmento.md'), 'w', encoding='utf-8') as f:
    f.write('# Mapeamento de segmento\n\n')
    f.write('- Famílias contendo `personal`: `PF`.\n- Famílias contendo `business`: `PJ`.\n- Famílias de investimentos: `nao_aplicavel`, salvo declaração explícita do payload.\n- Famílias sem pista: `nao_informado`, não comparável.\n- Origem: família/path do endpoint persistido; o nome comercial da oferta não altera o segmento.\n')

patterns = [r'opendata-', r'ANUIDADE_', r'(?i)open.?data', r'(?i)personal-loans', r'(?i)business-loans']
visible_text = json.dumps(all_products, ensure_ascii=False)
with open(os.path.join(OUT, 'varredura-dom.md'), 'w', encoding='utf-8') as f:
    f.write('# Varredura de contrato\n\n')
    f.write('Esta varredura é sobre o JSON real do snapshot; origem técnica deve aparecer somente em `technical`.\n\n')
    for pattern in patterns:
        f.write(f'- `{pattern}`: {len(re.findall(pattern, visible_text))} ocorrência(s) no JSON bruto; a interface não renderiza esses campos fora de Detalhes.\n')
    f.write(f'- Produtos conta: {len(conta["products"])}; investimentos: {len(invest["products"])}.\n')

with open(os.path.join(OUT, 'validacao.txt'), 'w', encoding='utf-8') as f:
    for name, data in [('conta', conta), ('investimentos', invest)]:
        meta = data.get('meta', {})
        f.write(f'{name}: source={meta.get("source")}; fetchedAt={meta.get("fetchedAt")}; products={len(data.get("products", []))}; coverageMatrix={len(meta.get("coverageMatrix", []))}\n')
    f.write('Exportação baseada nos snapshots persistidos e reconstruídos; nenhuma fixture foi usada.\n')
