import {
  Activity,
  ShieldCheck,
  Stethoscope,
  Wind,
  type LucideIcon,
} from 'lucide-react';

export function getExamPrefix(examId: string, examName: string): string {
  const idLower = examId.toLowerCase();
  const nameLower = examName.toLowerCase();
  if (idLower === 'uni' || nameLower.includes('universal')) return 'UNI';
  if (idLower === 'cxr' || nameLower.includes('chest')) return 'CXR';
  if (idLower === 'abd' || nameLower.includes('abdom')) return 'ABD';
  if (nameLower.includes('skull') || nameLower.includes('head')) return 'SKL';
  if (nameLower.includes('spine')) return 'SPN';
  if (nameLower.includes('pelvis') || nameLower.includes('hip')) return 'PLV';
  if (nameLower.includes('hand') || nameLower.includes('wrist')) return 'HND';

  const letters = examName.replace(/[^a-zA-Z]/g, '').toUpperCase();
  return (letters.slice(0, 3) || 'EXM').padEnd(3, 'X');
}

export function formatShortCode(
  examId: string,
  examName: string,
  indexZeroBased: number
): string {
  const prefix = getExamPrefix(examId, examName);
  const num = String(indexZeroBased + 1).padStart(2, '0');
  return `${prefix}-${num}`;
}

export function getExamIcon(examId: string, examName: string): LucideIcon {
  const idLower = examId.toLowerCase();
  const nameLower = examName.toLowerCase();
  if (idLower === 'uni' || nameLower.includes('universal')) return ShieldCheck;
  if (idLower === 'cxr' || nameLower.includes('chest')) return Wind;
  if (idLower === 'abd' || nameLower.includes('abdom')) return Activity;
  return Stethoscope;
}

export function getExamIconTint(examId: string, examName: string): string {
  const idLower = examId.toLowerCase();
  const nameLower = examName.toLowerCase();
  if (idLower === 'uni' || nameLower.includes('universal')) return 'text-teal-300 bg-teal-500/12 border-teal-400/25';
  if (idLower === 'cxr' || nameLower.includes('chest')) return 'text-sky-300 bg-sky-500/12 border-sky-400/25';
  if (idLower === 'abd' || nameLower.includes('abdom')) return 'text-amber-300 bg-amber-500/12 border-amber-400/25';
  return 'text-slate-200 bg-slate-500/12 border-slate-400/25';
}
