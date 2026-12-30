import * as XLSX from 'xlsx';
import { ShiftStatus, TeamType } from '../enums';
import { IMonthlyResult, IScheduleWeek, IShiftEntry, ITechnician } from '../interfaces';
import { computeExtraAwards, getTeamMaxScore, getTeamTotalScore } from './monthlyResult.service';
import { formatDateBR, formatMinutesToHours, MONTH_NAMES, timeToMinutes } from '../utils/time.utils';
import logoImgUrl from '../assets/logo.png';

const DAY_NAMES = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export const exportService = {
  formatWeekForWhatsApp(week: IScheduleWeek, techById: Map<string, ITechnician>): string {
    const matrizShifts = week.shifts.filter(
      (s) => techById.get(s.technicianId)?.team === TeamType.MATRIZ
    );
    const techMap = new Map<string, IShiftEntry[]>();
    for (const s of matrizShifts) {
      if (!techMap.has(s.technicianId)) techMap.set(s.technicianId, []);
      techMap.get(s.technicianId)!.push(s);
    }

    const workModeLabel =
      week.workMode === 'PRESENCIAL'
        ? '🏢 Presencial'
        : week.workMode === 'HOME_OFFICE'
        ? '🏠 Home Office'
        : (week.weekNumber - 1) % 2 === 0
        ? '🏠 Home Office'
        : '🏢 Presencial';

    const lines: string[] = [
      `📅 *ESCALA KRONOS — Semana ${week.weekNumber}* (${workModeLabel})`,
      `📆 Período: ${formatDateBR(week.startDate)} a ${formatDateBR(week.endDate)}`,
      '',
      '👥 *HORÁRIOS DA SEMANA:*',
    ];

    const sortedEntries = Array.from(techMap.entries()).sort(([idA, shiftsA], [idB, shiftsB]) => {
      const typicalStart = (arr: IShiftEntry[], id: string) => {
        const w = arr
          .filter((s) => s.status === ShiftStatus.TRABALHO && s.startTime)
          .map((s) => timeToMinutes(s.startTime));
        if (w.length > 0) {
          const freq = new Map<number, number>();
          for (const m of w) freq.set(m, (freq.get(m) ?? 0) + 1);
          return Array.from(freq.entries()).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
        }
        return 9999 + timeToMinutes(techById.get(id)?.baseStartTime);
      };
      const diff = typicalStart(shiftsA, idA) - typicalStart(shiftsB, idB);
      if (diff !== 0) return diff;
      return (techById.get(idA)?.name || '').localeCompare(techById.get(idB)?.name || '');
    });

    for (const [techId, shifts] of sortedEntries) {
      const name = techById.get(techId)?.name || 'TÉCNICO';
      if (shifts.every((s) => s.status === ShiftStatus.FERIAS)) {
        lines.push(`• *${name}*: 🏖️ FÉRIAS`);
        continue;
      }
      const workDay = shifts.find((s) => s.status === ShiftStatus.TRABALHO);
      const fri = shifts.find((s) => s.dayOfWeek === 5);
      const offs = shifts
        .filter((s) => s.status === ShiftStatus.FOLGA)
        .map((s) => DAY_NAMES[s.dayOfWeek])
        .join('/');
      const horario = workDay
        ? `${workDay.startTime}–${workDay.endTime} (Almoço ${workDay.lunchStart}–${workDay.lunchEnd})`
        : 'Plantão';
      const friNote =
        fri && fri.status === ShiftStatus.TRABALHO && fri.lunchStart && fri.lunchEnd
          ? fri.startTime && workDay?.startTime && fri.startTime !== workDay.startTime
            ? ` | Sex: ${fri.startTime}–${fri.endTime} (Almoço ${fri.lunchStart}–${fri.lunchEnd})`
            : ` | Sex almoço: ${fri.lunchStart}–${fri.lunchEnd}`
          : '';
      lines.push(`• *${name}*: ${horario}${friNote} | Folgas: *${offs || '-'}*`);
    }

    const satShifts = week.shifts.filter((s) => s.status === ShiftStatus.PLANTAO_SAB);
    const sunShifts = week.shifts.filter((s) => s.status === ShiftStatus.PLANTAO_DOM);
    const holShifts = week.shifts.filter((s) => s.status === ShiftStatus.PLANTAO_FERIADO);

    lines.push('', '🛠️ *PLANTÃO DE SÁBADO:*');
    for (const s of satShifts) {
      const name = techById.get(s.technicianId)?.name || '';
      lines.push(`• ${name}: ${s.startTime}–${s.endTime} (Almoço ${s.lunchStart}–${s.lunchEnd})`);
    }
    lines.push('• 📱 Apoio Alagoas (WhatsApp): 08:00–12:00 e 13:00–17:00');

    lines.push('', '☀️ *PLANTÃO DE DOMINGO:*');
    for (const s of sunShifts) {
      const name = techById.get(s.technicianId)?.name || '';
      lines.push(`• ${name}: ${s.startTime}–${s.endTime} (6h diretas)`);
    }

    if (holShifts.length > 0) {
      lines.push('', '🎉 *PLANTÃO DE FERIADO (PAGO):*');
      for (const s of holShifts) {
        const name = techById.get(s.technicianId)?.name || '';
        lines.push(`• ${formatDateBR(s.date)} — ${name}: ${s.startTime}–${s.endTime}`);
      }
    }

    return lines.join('\n');
  },

  exportMonthToExcel(
    weeks: IScheduleWeek[],
    techById: Map<string, ITechnician>,
    year: number,
    month: number
  ): void {
    const wb = XLSX.utils.book_new();
    for (const week of weeks) {
      const matrizShifts = week.shifts.filter(
        (s) => techById.get(s.technicianId)?.team === TeamType.MATRIZ
      );
      const techIds = Array.from(new Set(matrizShifts.map((s) => s.technicianId)));

      const rows = techIds.map((id) => {
        const shifts = matrizShifts.filter((s) => s.technicianId === id);
        const name = techById.get(id)?.name || '';
        const isVacation = shifts.every((s) => s.status === ShiftStatus.FERIAS);
        const refWork = shifts.find((s) => s.status === ShiftStatus.TRABALHO);
        const offs = shifts
          .filter((s) => s.status === ShiftStatus.FOLGA)
          .map((s) => DAY_NAMES[s.dayOfWeek])
          .join('/');
        const totalMin = shifts.reduce((acc, s) => acc + s.netMinutes, 0);

        return {
          Técnico: name,
          Status: isVacation ? 'FÉRIAS' : 'ATIVO',
          Entrada: isVacation ? '-' : refWork?.startTime || '-',
          'Almoço (Seg-Qui)':
            isVacation || !refWork?.lunchStart
              ? '-'
              : `${refWork.lunchStart} - ${refWork.lunchEnd}`,
          Saída: isVacation ? '-' : refWork?.endTime || '-',
          '2 Folgas': isVacation ? 'FÉRIAS' : offs || '-',
          'Carga Total': isVacation ? '0h00' : formatMinutesToHours(totalMin),
        };
      });

      const ws = XLSX.utils.json_to_sheet(rows);
      ws['!cols'] = [
        { wch: 18 },
        { wch: 12 },
        { wch: 12 },
        { wch: 20 },
        { wch: 12 },
        { wch: 14 },
        { wch: 14 },
      ];
      XLSX.utils.book_append_sheet(wb, ws, `Semana ${week.weekNumber}`);
    }

    XLSX.writeFile(wb, `Kronos_Escala_${year}_${String(month).padStart(2, '0')}.xlsx`);
  },

  async exportWeekToImage(
    week: IScheduleWeek,
    techById: Map<string, ITechnician>,
    filterTechId?: string | 'ALL'
  ): Promise<void> {
    const allMatriz = week.shifts.filter(
      (s) => techById.get(s.technicianId)?.team === TeamType.MATRIZ
    );

    const techMap = new Map<string, { tech: ITechnician; shifts: IShiftEntry[] }>();
    for (const s of allMatriz) {
      if (filterTechId && filterTechId !== 'ALL' && s.technicianId !== filterTechId) continue;
      const tech = techById.get(s.technicianId);
      if (!tech) continue;
      if (!techMap.has(s.technicianId)) techMap.set(s.technicianId, { tech, shifts: [] });
      techMap.get(s.technicianId)!.shifts.push(s);
    }
    const rows = Array.from(techMap.values()).sort((a, b) => {
      const typicalStart = (arr: IShiftEntry[], tech: ITechnician) => {
        const w = arr
          .filter((s) => s.status === ShiftStatus.TRABALHO && s.startTime)
          .map((s) => timeToMinutes(s.startTime));
        if (w.length > 0) {
          const freq = new Map<number, number>();
          for (const m of w) freq.set(m, (freq.get(m) ?? 0) + 1);
          return Array.from(freq.entries()).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
        }
        return 9999 + timeToMinutes(tech.baseStartTime);
      };
      const diff = typicalStart(a.shifts, a.tech) - typicalStart(b.shifts, b.tech);
      if (diff !== 0) return diff;
      return a.tech.name.localeCompare(b.tech.name);
    });

    const satShifts = week.shifts.filter((s) => s.status === ShiftStatus.PLANTAO_SAB);
    const sunShifts = week.shifts.filter((s) => s.status === ShiftStatus.PLANTAO_DOM);
    const holShifts = week.shifts.filter((s) => s.status === ShiftStatus.PLANTAO_FERIADO);

    const satDateBR = satShifts[0] ? formatDateBR(satShifts[0].date) : formatDateBR(week.endDate);
    const sunDateBR = sunShifts[0] ? formatDateBR(sunShifts[0].date) : formatDateBR(week.endDate);
    const monthRaw = new Date(week.year, week.month - 1, 1).toLocaleString('pt-BR', {
      month: 'long',
    });
    const monthLabel = `${monthRaw.charAt(0).toUpperCase()}${monthRaw.slice(1)}/${week.year}`;

    const W = 1560;
    const padX = 40;
    const gap = 24;
    const topBannerH = 108;
    const contentY = topBannerH + 26;
    const cardHeadH = 54;
    const colHeadH = 44;
    const rowH = 62;
    const leftBodyH = Math.max(rows.length * rowH, 320);

    const satBlockH = 44 + satShifts.length * 70 + 44;
    const sunBlockH = 44 + Math.max(1, sunShifts.length) * 70 + 14;
    const holBlockH = holShifts.length > 0 ? 44 + holShifts.length * 64 + 14 : 0;
    const rightInnerH =
      20 + satBlockH + 18 + sunBlockH + (holBlockH > 0 ? 18 + holBlockH : 0) + 20;

    const boardH = Math.max(cardHeadH + colHeadH + leftBodyH, cardHeadH + rightInnerH);
    const footerH = 52;
    const H = contentY + boardH + 22 + footerH + 22;

    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = W * scale;
    canvas.height = H * scale;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(scale, scale);

    ctx.fillStyle = '#F2F7FD';
    ctx.fillRect(0, 0, W, H);

    const headerGrad = ctx.createLinearGradient(0, 0, W, topBannerH);
    headerGrad.addColorStop(0, '#081730');
    headerGrad.addColorStop(0.55, '#11326B');
    headerGrad.addColorStop(1, '#1D56C2');
    ctx.fillStyle = headerGrad;
    ctx.fillRect(0, 0, W, topBannerH);

    const logo = await loadImage(logoImgUrl);
    if (logo) {
      const lh = 50;
      const lw = (logo.width / logo.height) * lh;
      ctx.drawImage(logo, padX, (topBannerH - lh) / 2, lw, lh);
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 26px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`Escala ${monthLabel}  •  ${week.weekNumber}ª Semana`, W - padX, 46);
    ctx.fillStyle = '#BAE6FD';
    ctx.font = '600 15px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(
      `Período: ${formatDateBR(week.startDate)} a ${formatDateBR(week.endDate)}/${week.year}`,
      W - padX,
      72
    );

    const usableW = W - padX * 2 - gap;
    const leftW = Math.round(usableW * 0.61);
    const rightW = usableW - leftW;
    const leftX = padX;
    const rightX = leftX + leftW + gap;

    // Card Esquerdo
    ctx.save();
    drawRoundedRect(ctx, leftX, contentY, leftW, boardH, 20);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.clip();

    const leftHeadGrad = ctx.createLinearGradient(leftX, contentY, leftX + leftW, contentY);
    leftHeadGrad.addColorStop(0, '#0C244A');
    leftHeadGrad.addColorStop(1, '#18448F');
    ctx.fillStyle = leftHeadGrad;
    ctx.fillRect(leftX, contentY, leftW, cardHeadH);

    drawRoundedRect(ctx, leftX + 18, contentY + 11, 96, 32, 10);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#E0F2FE';
    ctx.font = '800 14px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`${week.weekNumber}ª SEMANA`, leftX + 66, contentY + 32);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 17px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Horários Regulares (Seg a Sex)', leftX + 128, contentY + 33);

    const colY = contentY + cardHeadH;
    ctx.fillStyle = '#EEF5FF';
    ctx.fillRect(leftX, colY, leftW, colHeadH);

    const cTech = 265;
    const cEnt = 110;
    const cAlm = 175;
    const cSai = 110;
    const cFolga = leftW - (cTech + cEnt + cAlm + cSai);

    ctx.fillStyle = '#1E3A8A';
    ctx.font = '800 12px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('TÉCNICO', leftX + 24, colY + 27);
    ctx.textAlign = 'center';
    ctx.fillText('ENTRADA', leftX + cTech + cEnt / 2, colY + 27);
    ctx.fillText('ALMOÇO', leftX + cTech + cEnt + cAlm / 2, colY + 27);
    ctx.fillText('SAÍDA', leftX + cTech + cEnt + cAlm + cSai / 2, colY + 27);
    ctx.fillText('2 FOLGAS', leftX + cTech + cEnt + cAlm + cSai + cFolga / 2, colY + 27);

    const rowsStartY = colY + colHeadH;
    rows.forEach(({ tech, shifts }, idx) => {
      const ry = rowsStartY + idx * rowH;
      const isVacation = shifts.every((s) => s.status === ShiftStatus.FERIAS);
      const isSat = shifts.some((s) => s.status === ShiftStatus.PLANTAO_SAB);
      const isSun = shifts.some((s) => s.status === ShiftStatus.PLANTAO_DOM);
      const isHol = shifts.some((s) => s.status === ShiftStatus.PLANTAO_FERIADO);
      const isOnCall = isSat || isSun || isHol;
      const refWork = shifts.find((s) => s.status === ShiftStatus.TRABALHO);
      const offs = shifts
        .filter((s) => s.status === ShiftStatus.FOLGA)
        .map((s) => DAY_NAMES[s.dayOfWeek])
        .join(' / ');

      const isWeekendOnCall = isSat || isSun;

      if (isVacation) {
        ctx.fillStyle = '#FFFBEB';
        ctx.fillRect(leftX, ry, leftW, rowH);
      } else if (isWeekendOnCall) {
        ctx.fillStyle = '#FEF2F2';
        ctx.fillRect(leftX, ry, leftW, rowH);
      } else if (isOnCall) {
        ctx.fillStyle = '#F0F7FF';
        ctx.fillRect(leftX, ry, leftW, rowH);
      } else if (idx % 2 === 1) {
        ctx.fillStyle = '#FAFBFD';
        ctx.fillRect(leftX, ry, leftW, rowH);
      }

      if (isOnCall) {
        ctx.fillStyle = isWeekendOnCall ? '#DC2626' : '#2563EB';
        ctx.fillRect(leftX, ry + 6, 5, rowH - 12);
      }

      drawRoundedRect(ctx, leftX + 20, ry + 13, 36, 36, 10);
      ctx.fillStyle = isVacation ? '#FDE68A' : isWeekendOnCall ? '#DC2626' : isOnCall ? '#2563EB' : '#DBEAFE';
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = isVacation ? '#92400E' : isOnCall ? '#FFFFFF' : '#1E40AF';
      ctx.font = '800 14px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(tech.name.charAt(0), leftX + 38, ry + 36);

      ctx.textAlign = 'left';
      ctx.fillStyle = isWeekendOnCall ? '#B91C1C' : '#0B1E3D';
      ctx.font = '800 15px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(tech.name, leftX + 68, ry + (isOnCall ? 28 : 36));
      if (isOnCall) {
        ctx.fillStyle = isWeekendOnCall ? '#DC2626' : '#1D4ED8';
        ctx.font = '700 10px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(
          isSat ? 'PLANTÃO SÁBADO' : isSun ? 'PLANTÃO DOMINGO' : 'PLANTÃO FERIADO',
          leftX + 68,
          ry + 45
        );
      }

      if (isVacation) {
        const vacX = leftX + cTech + 12;
        const vacW = leftW - cTech - 28;
        drawRoundedRect(ctx, vacX, ry + 13, vacW, 36, 10);
        ctx.fillStyle = '#FEF3C7';
        ctx.fill();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#92400E';
        ctx.font = '800 14px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText('FÉRIAS — Afastado nesta semana', vacX + vacW / 2, ry + 36);
        return;
      }

      ctx.textAlign = 'center';
      ctx.fillStyle = isOnCall ? '#1D4ED8' : '#0B1E3D';
      ctx.font = '700 15px "JetBrains Mono", monospace';
      ctx.fillText(refWork?.startTime || '—', leftX + cTech + cEnt / 2, ry + 36);

      ctx.fillStyle = '#334155';
      ctx.font = '600 14px "JetBrains Mono", monospace';
      ctx.fillText(
        refWork?.lunchStart && refWork?.lunchEnd
          ? `${refWork.lunchStart} às ${refWork.lunchEnd}`
          : '—',
        leftX + cTech + cEnt + cAlm / 2,
        ry + 36
      );

      ctx.fillStyle = isOnCall ? '#1D4ED8' : '#0B1E3D';
      ctx.font = '700 15px "JetBrains Mono", monospace';
      ctx.fillText(refWork?.endTime || '—', leftX + cTech + cEnt + cAlm + cSai / 2, ry + 36);

      const fcx = leftX + cTech + cEnt + cAlm + cSai + cFolga / 2;
      drawRoundedRect(ctx, fcx - 64, ry + 16, 128, 30, 15);
      ctx.fillStyle = isOnCall ? '#DBEAFE' : '#EFF6FF';
      ctx.fill();
      ctx.fillStyle = isOnCall ? '#1D4ED8' : '#1E3A8A';
      ctx.font = '700 13px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(offs || '—', fcx, ry + 36);
    });

    ctx.restore();
    drawRoundedRect(ctx, leftX, contentY, leftW, boardH, 20);
    ctx.strokeStyle = '#CBD9EC';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Card Direito (Plantões)
    ctx.save();
    drawRoundedRect(ctx, rightX, contentY, rightW, boardH, 20);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.clip();

    const rightHeadGrad = ctx.createLinearGradient(rightX, contentY, rightX + rightW, contentY);
    rightHeadGrad.addColorStop(0, '#0284C7');
    rightHeadGrad.addColorStop(1, '#1D4ED8');
    ctx.fillStyle = rightHeadGrad;
    ctx.fillRect(rightX, contentY, rightW, cardHeadH);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('PLANTÕES DA SEMANA', rightX + 24, contentY + 34);

    let curY = contentY + cardHeadH + 20;
    const innerX = rightX + 20;
    const innerW = rightW - 40;

    // Sábado
    drawRoundedRect(ctx, innerX, curY, innerW, satBlockH, 16);
    ctx.fillStyle = '#F4F9FF';
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#1D4ED8';
    ctx.font = '800 14px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`SÁBADO  •  ${satDateBR}`, innerX + 16, curY + 28);

    let sy = curY + 42;
    satShifts.forEach((s) => {
      const name = techById.get(s.technicianId)?.name || '';
      drawRoundedRect(ctx, innerX + 12, sy, innerW - 24, 58, 12);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#0B1E3D';
      ctx.font = '800 15px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(name, innerX + 26, sy + 27);
      ctx.fillStyle = '#64748B';
      ctx.font = '600 12px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(`Almoço: ${s.lunchStart} às ${s.lunchEnd}`, innerX + 26, sy + 46);

      const pill = `${s.startTime} às ${s.endTime}`;
      ctx.font = '800 13px "JetBrains Mono", monospace';
      const pw = ctx.measureText(pill).width + 22;
      drawRoundedRect(ctx, innerX + innerW - 24 - pw, sy + 15, pw, 28, 8);
      ctx.fillStyle = '#DBEAFE';
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#1D4ED8';
      ctx.fillText(pill, innerX + innerW - 24 - pw / 2, sy + 34);
      sy += 68;
    });

    drawRoundedRect(ctx, innerX + 12, sy, innerW - 24, 32, 10);
    ctx.fillStyle = '#E0F2FE';
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0369A1';
    ctx.font = '700 12px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Apoio Alagoas (WhatsApp): 08:00–12:00 e 13:00–17:00', innerX + innerW / 2, sy + 21);

    curY += satBlockH + 18;

    // Domingo
    drawRoundedRect(ctx, innerX, curY, innerW, sunBlockH, 16);
    ctx.fillStyle = '#F0F9FF';
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0369A1';
    ctx.font = '800 14px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`DOMINGO  •  ${sunDateBR}`, innerX + 16, curY + 28);

    let dy = curY + 42;
    sunShifts.forEach((s) => {
      const name = techById.get(s.technicianId)?.name || '';
      drawRoundedRect(ctx, innerX + 12, dy, innerW - 24, 58, 12);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#0B1E3D';
      ctx.font = '800 15px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(name, innerX + 26, dy + 27);
      ctx.fillStyle = '#64748B';
      ctx.font = '600 12px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('6h diretas • Folga Sex e Sáb', innerX + 26, dy + 46);

      const pill = `${s.startTime} às ${s.endTime}`;
      ctx.font = '800 13px "JetBrains Mono", monospace';
      const pw = ctx.measureText(pill).width + 22;
      drawRoundedRect(ctx, innerX + innerW - 24 - pw, dy + 15, pw, 28, 8);
      ctx.fillStyle = '#E0F2FE';
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0369A1';
      ctx.fillText(pill, innerX + innerW - 24 - pw / 2, dy + 34);
      dy += 68;
    });

    ctx.restore();
    drawRoundedRect(ctx, rightX, contentY, rightW, boardH, 20);
    ctx.strokeStyle = '#CBD9EC';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const suffix =
      filterTechId && filterTechId !== 'ALL' && rows[0]
        ? `_${rows[0].tech.name.replace(/\s+/g, '_')}`
        : '';
    const link = document.createElement('a');
    link.download = `Kronos_Escala_Sem${week.weekNumber}${suffix}_${week.year}_${String(
      week.month
    ).padStart(2, '0')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  },

  buildPaidHolidayOvertimeEntries(
    weeks: IScheduleWeek[],
    techById: Map<string, ITechnician>,
    year: number,
    month: number
  ): Array<{
    technicianId: string;
    technicianName: string;
    date: string;
    holidayName: string;
    startTime: string;
    endTime: string;
    lunch: string;
    minutes: number;
    formattedHours: string;
  }> {
    const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
    const seen = new Set<string>();
    const entries: Array<{
      technicianId: string;
      technicianName: string;
      date: string;
      holidayName: string;
      startTime: string;
      endTime: string;
      lunch: string;
      minutes: number;
      formattedHours: string;
    }> = [];

    for (const w of weeks) {
      for (const s of w.shifts) {
        if (s.status !== ShiftStatus.PLANTAO_FERIADO || !s.isPaidHoliday) continue;
        if (!s.date.startsWith(monthPrefix)) continue;
        const key = `${s.technicianId}_${s.date}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const techName = techById.get(s.technicianId)?.name || s.technician?.name || 'Técnico';
        const holidayName = (s.notes || 'Feriado Pago').replace(/^Feriado:\s*/i, '');
        entries.push({
          technicianId: s.technicianId,
          technicianName: techName,
          date: s.date,
          holidayName,
          startTime: s.startTime || '—',
          endTime: s.endTime || '—',
          lunch: s.lunchStart && s.lunchEnd ? `${s.lunchStart} às ${s.lunchEnd}` : '—',
          minutes: s.netMinutes,
          formattedHours: formatMinutesToHours(s.netMinutes),
        });
      }
    }

    return entries.sort(
      (a, b) => a.date.localeCompare(b.date) || a.technicianName.localeCompare(b.technicianName)
    );
  },

  formatHrPaidHolidaysText(
    weeks: IScheduleWeek[],
    techById: Map<string, ITechnician>,
    year: number,
    month: number
  ): string {
    const entries = this.buildPaidHolidayOvertimeEntries(weeks, techById, year, month);
    const monthLabel = `${MONTH_NAMES[month - 1]}/${year}`;
    if (entries.length === 0) {
      return `Relatório RH — Horas Extras Feriados (${monthLabel})\nNenhum plantão de feriado pago registrado neste mês.`;
    }

    const totalMin = entries.reduce((acc, e) => acc + e.minutes, 0);
    const lines = [
      `*RELATÓRIO RH — HORAS EXTRAS EM FERIADOS (${monthLabel})*`,
      '',
    ];

    for (const e of entries) {
      lines.push(
        `• *${e.technicianName}* — ${formatDateBR(e.date)}/${e.date.slice(0, 4)} (${e.holidayName}): ${e.startTime} às ${e.endTime} (Almoço ${e.lunch}) → *${e.formattedHours} extras pagas*`
      );
    }

    lines.push('');
    lines.push(`*Total Geral de Horas Extras Pagas:* ${formatMinutesToHours(totalMin)}`);
    return lines.join('\n');
  },

  exportHrPaidHolidaysExcel(
    weeks: IScheduleWeek[],
    techById: Map<string, ITechnician>,
    year: number,
    month: number
  ): void {
    const entries = this.buildPaidHolidayOvertimeEntries(weeks, techById, year, month);
    const totalMin = entries.reduce((acc, e) => acc + e.minutes, 0);

    const rows = entries.map((e) => ({
      Técnico: e.technicianName,
      Data: `${formatDateBR(e.date)}/${e.date.slice(0, 4)}`,
      Feriado: e.holidayName,
      Expediente: `${e.startTime} às ${e.endTime}`,
      Almoço: e.lunch,
      'Horas Extras Pagas': e.formattedHours,
    }));

    rows.push({
      Técnico: 'TOTAL GERAL',
      Data: '',
      Feriado: `${entries.length} plantão(ões)`,
      Expediente: '',
      Almoço: '',
      'Horas Extras Pagas': formatMinutesToHours(totalMin),
    });

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 22 },
      { wch: 14 },
      { wch: 28 },
      { wch: 18 },
      { wch: 18 },
      { wch: 20 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'Horas Extras Feriados RH');
    XLSX.writeFile(
      wb,
      `Kronos_RH_HorasExtras_Feriados_${year}_${String(month).padStart(2, '0')}.xlsx`
    );
  },

  formatMonthlyResultForMessage(result: IMonthlyResult): string {
    const monthUpper = MONTH_NAMES[result.month - 1].toUpperCase();
    const totalTeam = getTeamTotalScore(result.teamCriteria);
    const maxTeam = getTeamMaxScore(result.teamCriteria);
    const extraAwards = computeExtraAwards(result.individuals, result.extraAwardsOverride);

    const formatBRL = (val: number) =>
      val.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    const lines: string[] = [
      `Vamos ao Resultado do Mês de *${monthUpper}/${result.year}* - Vamos lá ao resultado 🚨🎉`,
      '',
      '📊 *RESULTADO GERAL INDIVIDUAL* 👀',
    ];

    for (const ind of result.individuals) {
      const obsPart = ind.obs?.trim() ? ` — ${ind.obs.trim()}` : '';
      lines.push(`• *${ind.tier} - ${ind.technicianName}*: ${ind.points} pts${obsPart}`);
    }

    if (extraAwards.length > 0) {
      lines.push('', '🏆 *RESULTADO DA PREMIAÇÃO EXTRA!* 🎉');
      for (const award of extraAwards) {
        lines.push(
          `*${award.tier}: ${award.technicianName}* (${award.positiveEvaluations} avaliações positivas) 🏅`
        );
      }
    }

    lines.push('', '📈 *RESULTADO POR EQUIPE*');
    for (const c of result.teamCriteria) {
      lines.push(`• ${c.name}: *${c.score}*`);
    }
    lines.push(`• *Total Geral: ${totalTeam}*${maxTeam !== totalTeam ? ` / ${maxTeam}` : ''}`);

    if (totalTeam >= 100 && result.raffle.bonusAmount > 0) {
      const desc = result.raffle.bonusDescription || 'Flash ou brindes';
      lines.push(
        '',
        `Equipe conseguiu bônus para sorteio *${desc}* 🤩 No valor de *R$ ${formatBRL(result.raffle.bonusAmount)}*`
      );
      if (result.raffle.winnerNames.length > 0) {
        const names = result.raffle.winnerNames;
        const formattedNames =
          names.length === 1
            ? names[0]
            : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
        const perWinner = result.raffle.bonusAmount / names.length;
        lines.push(
          `Os ganhadores do sorteio foram: *${formattedNames}*... Cada um receberá *R$ ${formatBRL(perWinner)}* 🎉`
        );
      }
    } else {
      lines.push(
        '',
        `Meta da equipe para o sorteio: *${totalTeam}/100* (necessário 100 pontos para liberar o bônus).`
      );
    }

    return lines.join('\n');
  },

  async exportMonthlyResultToImage(result: IMonthlyResult): Promise<void> {
    const monthUpper = MONTH_NAMES[result.month - 1].toUpperCase();
    const totalTeam = getTeamTotalScore(result.teamCriteria);
    const extraAwards = computeExtraAwards(result.individuals, result.extraAwardsOverride);
    const formatBRL = (val: number) =>
      val.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    const width = 1080;
    const rowH = 38;
    const indTableH = 44 + 34 + Math.max(1, result.individuals.length) * rowH;
    const teamTableH = 44 + 34 + (result.teamCriteria.length + 1) * rowH;
    const extraH = extraAwards.length > 0 ? 52 + extraAwards.length * 36 : 0;
    const raffleH = 124;
    const height = Math.max(760, 145 + Math.max(indTableH, teamTableH + extraH + 24) + raffleH + 70);

    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(scale, scale);

    // Background
    ctx.fillStyle = '#F4F7FC';
    ctx.fillRect(0, 0, width, height);

    // Header
    const headerGrad = ctx.createLinearGradient(0, 0, width, 110);
    headerGrad.addColorStop(0, '#0B1E3D');
    headerGrad.addColorStop(0.55, '#13326B');
    headerGrad.addColorStop(1, '#1D4ED8');
    ctx.fillStyle = headerGrad;
    ctx.fillRect(0, 0, width, 110);

    const logo = await loadImage(logoImgUrl);
    if (logo) {
      const logoH = 48;
      const logoW = (logo.width / logo.height) * logoH;
      ctx.drawImage(logo, 36, 31, logoW, logoH);
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 26px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`RESULTADO DO MÊS — ${monthUpper}/${result.year}`, width - 36, 65);

    const pad = 36;
    const gap = 24;
    const leftW = 540;
    const rightX = pad + leftW + gap;
    const rightW = width - rightX - pad;
    const topY = 136;

    // --- Left Card: Resultado Geral Individual ---
    drawRoundedRect(ctx, pad, topY, leftW, indTableH, 14);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Title bar
    drawRoundedRect(ctx, pad, topY, leftW, 44, 14);
    ctx.fillStyle = '#FACC15';
    ctx.fill();
    ctx.fillRect(pad, topY + 24, leftW, 20);
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Resultado Geral Individual', pad + leftW / 2, topY + 28);

    // Table header
    const indHeaderY = topY + 44;
    ctx.fillStyle = '#DBEAFE';
    ctx.fillRect(pad, indHeaderY, leftW, 34);
    ctx.fillStyle = '#1E3A8A';
    ctx.font = 'bold 13px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('TÉCNICOS', pad + 16, indHeaderY + 22);
    ctx.textAlign = 'center';
    ctx.fillText('PONTOS', pad + 290, indHeaderY + 22);
    ctx.textAlign = 'left';
    ctx.fillText('OBS', pad + 355, indHeaderY + 22);

    // Rows
    result.individuals.forEach((ind, idx) => {
      const y = indHeaderY + 34 + idx * rowH;
      ctx.fillStyle = idx % 2 === 0 ? '#ECFDF5' : '#F8FAFC';
      ctx.fillRect(pad, y, leftW, rowH);
      ctx.strokeStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.moveTo(pad, y);
      ctx.lineTo(pad + leftW, y);
      ctx.stroke();

      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 13px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${ind.tier} - ${ind.technicianName}`, pad + 16, y + 24);

      ctx.fillStyle = ind.points >= 10 ? '#047857' : '#B45309';
      ctx.font = 'bold 14px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(ind.points), pad + 290, y + 24);

      ctx.fillStyle = '#334155';
      ctx.font = '13px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(ind.obs || '-', pad + 355, y + 24);
    });

    // --- Right Top Card: Resultado Por Equipe ---
    drawRoundedRect(ctx, rightX, topY, rightW, teamTableH, 14);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#CBD5E1';
    ctx.stroke();

    drawRoundedRect(ctx, rightX, topY, rightW, 44, 14);
    ctx.fillStyle = '#FDE68A';
    ctx.fill();
    ctx.fillRect(rightX, topY + 24, rightW, 20);
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Resultado Por Equipe', rightX + rightW / 2, topY + 28);

    const teamHeaderY = topY + 44;
    ctx.fillStyle = '#FEF3C7';
    ctx.fillRect(rightX, teamHeaderY, rightW, 34);
    ctx.fillStyle = '#92400E';
    ctx.font = 'bold 13px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('CRITÉRIO', rightX + 16, teamHeaderY + 22);
    ctx.textAlign = 'right';
    ctx.fillText('PONTUAÇÃO', rightX + rightW - 18, teamHeaderY + 22);

    result.teamCriteria.forEach((c, idx) => {
      const y = teamHeaderY + 34 + idx * rowH;
      ctx.fillStyle = idx % 2 === 0 ? '#ECFDF5' : '#F8FAFC';
      ctx.fillRect(rightX, y, rightW, rowH);
      ctx.strokeStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.moveTo(rightX, y);
      ctx.lineTo(rightX + rightW, y);
      ctx.stroke();

      ctx.fillStyle = '#0F172A';
      ctx.font = '13px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(c.name, rightX + 16, y + 24);

      ctx.fillStyle = '#047857';
      ctx.font = 'bold 14px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(String(c.score), rightX + rightW - 22, y + 24);
    });

    const totalY = teamHeaderY + 34 + result.teamCriteria.length * rowH;
    ctx.fillStyle = '#DBEAFE';
    ctx.fillRect(rightX, totalY, rightW, rowH);
    ctx.fillStyle = '#0B1E3D';
    ctx.font = 'bold 14px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Total Geral', rightX + 16, totalY + 24);
    ctx.textAlign = 'right';
    ctx.fillText(String(totalTeam), rightX + rightW - 22, totalY + 24);

    // --- Right Bottom Card: Premiação Extra ---
    if (extraAwards.length > 0) {
      const extraY = topY + teamTableH + 20;
      drawRoundedRect(ctx, rightX, extraY, rightW, extraH, 14);
      ctx.fillStyle = '#0F766E';
      ctx.fill();

      ctx.fillStyle = '#CCFBF1';
      ctx.font = 'bold 14px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('PREMIAÇÃO EXTRA (AVALIAÇÕES POSITIVAS)', rightX + 18, extraY + 30);

      extraAwards.forEach((a, idx) => {
        const y = extraY + 60 + idx * 34;
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 15px "Segoe UI", Arial, sans-serif';
        ctx.fillText(
          `${a.tier}: ${a.technicianName} (${a.positiveEvaluations} avaliações positivas)`,
          rightX + 18,
          y
        );
      });
    }

    // --- Bottom Full-Width Card: Bônus & Sorteio ---
    const bottomY = topY + Math.max(indTableH, teamTableH + (extraH ? extraH + 20 : 0)) + 26;
    drawRoundedRect(ctx, pad, bottomY, width - pad * 2, raffleH, 16);
    const raffleGrad = ctx.createLinearGradient(pad, bottomY, width - pad, bottomY + raffleH);
    if (totalTeam >= 100) {
      raffleGrad.addColorStop(0, '#0B1E3D');
      raffleGrad.addColorStop(1, '#1E40AF');
    } else {
      raffleGrad.addColorStop(0, '#334155');
      raffleGrad.addColorStop(1, '#475569');
    }
    ctx.fillStyle = raffleGrad;
    ctx.fill();

    ctx.textAlign = 'left';
    if (totalTeam >= 100) {
      ctx.fillStyle = '#FDE047';
      ctx.font = 'bold 15px "Segoe UI", Arial, sans-serif';
      ctx.fillText(
        `BÔNUS LIBERADO • ${result.raffle.bonusDescription || 'Flash ou brindes'} — R$ ${formatBRL(result.raffle.bonusAmount)}`,
        pad + 24,
        bottomY + 38
      );

      if (result.raffle.winnerNames.length > 0) {
        const names = result.raffle.winnerNames;
        const formattedNames =
          names.length === 1
            ? names[0]
            : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
        const perWinner = result.raffle.bonusAmount / names.length;

        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 20px "Segoe UI", Arial, sans-serif';
        ctx.fillText(`Ganhadores do sorteio: ${formattedNames}`, pad + 24, bottomY + 74);

        ctx.fillStyle = '#BFDBFE';
        ctx.font = '14px "Segoe UI", Arial, sans-serif';
        ctx.fillText(
          `Cada ganhador receberá R$ ${formatBRL(perWinner)} • Regra: 2 vitórias seguidas = 1 mês fora`,
          pad + 24,
          bottomY + 102
        );
      } else {
        ctx.fillStyle = '#E2E8F0';
        ctx.font = '15px "Segoe UI", Arial, sans-serif';
        ctx.fillText(
          'Equipe atingiu 100 pontos! Sorteio pendente de realização.',
          pad + 24,
          bottomY + 76
        );
      }
    } else {
      ctx.fillStyle = '#FDE68A';
      ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
      ctx.fillText(
        `Meta da equipe não atingida (${totalTeam}/100 pontos)`,
        pad + 24,
        bottomY + 54
      );
      ctx.fillStyle = '#E2E8F0';
      ctx.font = '14px "Segoe UI", Arial, sans-serif';
      ctx.fillText(
        'O bônus e sorteio são liberados quando a equipe atinge 100 pontos no mês.',
        pad + 24,
        bottomY + 84
      );
    }

    const link = document.createElement('a');
    link.download = `Kronos_Resultado_${result.year}_${String(result.month).padStart(2, '0')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  },
};
