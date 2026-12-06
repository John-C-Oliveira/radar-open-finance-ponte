import { useState } from "react";
import { checkClientClaim, type ClientClaim, type FinanceProduct, type ProductCategory } from "@shared/openFinance";

export default function ClaimPanel({ products }: { products: FinanceProduct[] }) {
  const institutions = [...new Set(products.map(product => product.institution))].sort();
  const [institution, setInstitution] = useState(institutions[0] ?? "");
  const [value, setValue] = useState("5");
  const [periodicity, setPeriodicity] = useState("a.m.");
  const [result, setResult] = useState<ReturnType<typeof checkClientClaim> | null>(null);
  const submit = () => {
    const offer = products.find(product => product.institution === institution && product.dataState === "confirmado");
    const claim: ClientClaim = { institution, segment: "PF", category: (offer?.category ?? "emprestimo") as ProductCategory, metricKey: offer?.metricKey ?? "JUROS", value: Number(value), unit: offer?.unit ?? "%", base: offer?.base ?? "%", periodicity };
    setResult(checkClientClaim(claim, products));
  };
  const verdict: Record<string, string> = { dentro_do_publico: "Dentro do público", melhor_que_o_publico: "Melhor que o público", pior_que_o_publico: "Pior que o público", nao_verificavel: "Não verificável" };
  return <section className="rounded-2xl border border-[#dce5df] bg-white p-5 shadow-sm"><div className="mb-3"><h2 className="text-sm font-black text-[#102236]">Conferir proposta do cliente</h2><p className="mt-1 text-xs leading-5 text-[#71837e]">O valor informado é uma alegação a validar. O Radar mostra condições públicas de referência; ofertas personalizadas podem não aparecer.</p></div><div className="grid gap-3 sm:grid-cols-3"><label className="text-xs font-bold">Banco<select value={institution} onChange={e => setInstitution(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#dce5df] px-2">{institutions.map(item => <option key={item}>{item}</option>)}</select></label><label className="text-xs font-bold">Valor<input value={value} onChange={e => setValue(e.target.value)} type="number" className="mt-1 h-10 w-full rounded-xl border border-[#dce5df] px-2" /></label><label className="text-xs font-bold">Periodicidade<select value={periodicity} onChange={e => setPeriodicity(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#dce5df] px-2"><option>a.m.</option><option>a.a.</option><option>do CDI</option></select></label></div><button onClick={submit} className="mt-4 rounded-xl bg-[#102236] px-4 py-2.5 text-xs font-extrabold text-white">Conferir condição pública</button>{result ? <div className="mt-4 rounded-xl border border-[#e4ebe5] bg-[#f8fbf7] p-4"><div className="text-sm font-black text-[#102236]">{verdict[result.verdict]}</div>{result.publicRange ? <p className="mt-1 text-xs text-[#60736d]">Faixa pública: {result.publicRange.min}–{result.publicRange.max}</p> : null}<ul className="mt-2 list-disc pl-4 text-xs text-[#71837e]">{result.reasons.length ? result.reasons.map(reason => <li key={reason}>{reason}</li>) : <li>Condições compatíveis com a faixa pública encontrada.</li>}</ul></div> : null}</section>;
}
