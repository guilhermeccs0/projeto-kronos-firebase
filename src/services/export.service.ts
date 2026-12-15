import * as XLSX from 'xlsx';
import { ShiftStatus, TeamType } from '../enums';
import { IScheduleWeek, IShiftEntry, ITechnician } from '../interfaces';
import { formatDateBR, formatMinutesToHours, MONTH_NAMES } from '../utils/time.utils';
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

    const lines: string[] = [
      `📅 *ESCALA SUPORTE INFARMA — Semana ${week.weekNumber}*`,
      `📆 Período: ${formatDateBR(week.startDate)} a ${formatDateBR(week.endDate)}`,
      '',
      '👥 *HORÁRIOS DA SEMANA:*',
    ];

    for (const [techId, shifts] of techMap) {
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
          ? ` | Sex almoço: ${fri.lunchStart}–${fri.lunchEnd}`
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
    const rows = Array.from(techMap.values());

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
      const isVacation = shifts.some((s) => s.status === ShiftStatus.FERIAS);
      const isSat = shifts.some((s) => s.status === ShiftStatus.PLANTAO_SAB);
      const isSun = shifts.some((s) => s.status === ShiftStatus.PLANTAO_DOM);
      const isHol = shifts.some((s) => s.status === ShiftStatus.PLANTAO_FERIADO);
      const isOnCall = isSat || isSun || isHol;
      const refWork = shifts.find((s) => s.status === ShiftStatus.TRABALHO);
      const offs = shifts
        .filter((s) => s.status === ShiftStatus.FOLGA)
        .map((s) => DAY_NAMES[s.dayOfWeek])
        .join(' / ');

      if (isVacation) {
        ctx.fillStyle = '#FFFBEB';
        ctx.fillRect(leftX, ry, leftW, rowH);
      } else if (isOnCall) {
        ctx.fillStyle = '#F0F7FF';
        ctx.fillRect(leftX, ry, leftW, rowH);
      } else if (idx % 2 === 1) {
        ctx.fillStyle = '#FAFBFD';
        ctx.fillRect(leftX, ry, leftW, rowH);
      }

      if (isOnCall) {
        ctx.fillStyle = isSun ? '#0284C7' : '#2563EB';
        ctx.fillRect(leftX, ry + 6, 5, rowH - 12);
      }

      drawRoundedRect(ctx, leftX + 20, ry + 13, 36, 36, 10);
      ctx.fillStyle = isVacation ? '#FDE68A' : isOnCall ? '#2563EB' : '#DBEAFE';
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = isVacation ? '#92400E' : isOnCall ? '#FFFFFF' : '#1E40AF';
      ctx.font = '800 14px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(tech.name.charAt(0), leftX + 38, ry + 36);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#0B1E3D';
      ctx.font = '800 15px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(tech.name, leftX + 68, ry + (isOnCall ? 28 : 36));
      if (isOnCall) {
        ctx.fillStyle = isSun ? '#0369A1' : '#1D4ED8';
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
};
