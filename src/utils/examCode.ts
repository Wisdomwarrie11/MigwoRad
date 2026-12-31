import {
  Activity,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpFromLine,
  Baby,
  BadgeCheck,
  Bed,
  Clock,
  Hand,
  HeartHandshake,
  Magnet,
  MoveHorizontal,
  Paperclip,
  RotateCw,
  ScanLine,
  ShieldCheck,
  Shirt,
  Smile,
  Stethoscope,
  UserCheck,
  Waves,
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
  if (idLower === 'uni' || nameLower.includes('universal'))
    return 'text-teal-300 bg-teal-500/12 border-teal-400/25';
  if (idLower === 'cxr' || nameLower.includes('chest'))
    return 'text-sky-300 bg-sky-500/12 border-sky-400/25';
  if (idLower === 'abd' || nameLower.includes('abdom'))
    return 'text-amber-300 bg-amber-500/12 border-amber-400/25';
  return 'text-slate-200 bg-slate-500/12 border-slate-400/25';
}

/**
 * Picks a specific, recognizable icon for each clinical instruction
 * based on its ID or plain-language title.
 */
export function getInstructionIcon(
  instructionId: string,
  title: string,
  examId = '',
  examName = ''
): LucideIcon {
  const key = `${instructionId} ${title}`.toLowerCase();

  if (key.includes('welcome') || key.includes('hello') || key.includes('greet')) {
    return Smile;
  }
  if (key.includes('metal') || key.includes('jewel') || key.includes('watch') || key.includes('coin')) {
    return Magnet;
  }
  if (key.includes('pregnan') || key.includes('belle') || key.includes('expecting')) {
    return Baby;
  }
  if (key.includes('bra') || key.includes('wig') || key.includes('pin') || key.includes('hair')) {
    return Paperclip;
  }
  if (key.includes('gown') || key.includes('cloth')) {
    return Shirt;
  }
  if (key.includes('dress')) {
    return UserCheck;
  }
  if (key.includes('worry') || key.includes('fear') || key.includes('reassur') || key.includes('calm')) {
    return HeartHandshake;
  }
  if (key.includes('face') && key.includes('board')) {
    return ScanLine;
  }
  if (key.includes('stand') || key.includes('board') || key.includes('detector')) {
    return ScanLine;
  }
  if (key.includes('lie') || key.includes('table') || key.includes('flat')) {
    return Bed;
  }
  if (key.includes('shoulder') || key.includes('clear of side') || key.includes('away from')) {
    return MoveHorizontal;
  }
  if (key.includes('arms up') || key.includes('raise') || key.includes('above')) {
    return ArrowUp;
  }
  if (key.includes('turn') || key.includes('side')) {
    return RotateCw;
  }
  if (key.includes('hold') || key.includes('stop')) {
    return Hand;
  }
  if (key.includes('breath in') || key.includes('breathe in') || key.includes('inhale') || key.includes('deep breath')) {
    return ArrowDownToLine;
  }
  if (key.includes('breath out') || key.includes('breathe out') || key.includes('exhale')) {
    return ArrowUpFromLine;
  }
  if (key.includes('breathe normal') || key.includes('normal')) {
    return Wind;
  }
  if (key.includes('relax')) {
    return Waves;
  }
  if (key.includes('done') || key.includes('finish') || key.includes('complete') || key.includes('thank')) {
    return BadgeCheck;
  }
  if (key.includes('wait') || key.includes('moment')) {
    return Clock;
  }

  return getExamIcon(examId, examName);
}
