from pathlib import Path
p=Path('/home/ubuntu/radaropen/shared/openFinance.ts')
s=p.read_text()
s=s.replace('  metricLabel?: string;\n', '  metricLabel?: string;\n  metricKey?: string;\n')
s=s.replace('  coverage?: "completo" | "parcial" | "unavailable";\n', '  coverage?: "completo" | "parcial" | "unavailable";\n  coverageReason?: string;\n  termBucket?: string | null;\n  graceBucket?: string | null;\n  redemptionTerm?: string | null;\n')
p.write_text(s)

p=Path('/home/ubuntu/radaropen/server/openFinance.ts')
s=p.read_text()
old='''function periodicityFromTrigger(trigger: string | null, fieldName: string) {
  const text = `${trigger ?? ""} ${fieldName}`.normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLowerCase();
  if (/monthlyfee|mes|mensal|por mes/.test(text)) return "mensal";
  if (/12 meses|anual|uma vez a cada 12 meses|anuidade/.test(text)) return "anual";
  if (/contratacao|renovacao|abertura/.test(text)) return "por contratação";
  if (/evento|por unidade|cada|emissao|saque|transferencia|ted|doc|cheque|ordem/.test(text)) return "por evento";
  return "não informada";
}'''
new='''function periodicityFromTrigger(trigger: string | null, fieldName: string) {
  const text = `${trigger ?? ""} ${fieldName}`.normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLowerCase();
  if (/\\bmonthlyfee\\b/.test(text)) return "mensal";
  if (/\\b(12 meses|doze meses|anual|anualmente|anuidade|por ano)\\b/.test(text)) return "anual";
  if (/\\b(mensal|mensalmente|por mes|ao mes|cada mes)\\b/.test(text)) return "mensal";
  if (/\\b(contratacao|renovacao|abertura)\\b/.test(text)) return "por contratação";
  if (/\\b(evento|por unidade|emissao|saque|transferencia|ted|doc|cheque|ordem)\\b/.test(text)) return "por evento";
  return "não informada";
}'''
assert old in s
p.write_text(s.replace(old,new))
PY
python3 /home/ubuntu/radaropen/scripts/round05-types.py
