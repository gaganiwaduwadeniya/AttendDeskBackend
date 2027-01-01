import PDFDocument from 'pdfkit';
import { DateTime } from 'luxon';

export function formatLkr(amount) {
  if (amount === null || amount === undefined) return 'Not set';
  return `LKR ${Number(amount).toLocaleString('en-LK', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function sanitizeCsvCell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  // Neutralize spreadsheet formula triggers to prevent CSV formula injection
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function formatTime(isoOrDate, timezone, workDate) {
  if (!isoOrDate) return '';
  const dt =
    isoOrDate instanceof Date
      ? DateTime.fromJSDate(isoOrDate, { zone: 'utc' })
      : DateTime.fromISO(String(isoOrDate), { zone: 'utc' });
  if (!dt.isValid) return '';
  const local = dt.setZone(timezone);
  return local.toFormat(workDate && local.toISODate() !== workDate ? 'yyyy-LL-dd hh:mm:ss a' : 'hh:mm:ss a');
}

export function buildAttendanceCsv(report) {
  const rows = [
    ['Employee ID', report.employee.employeeId || ''],
    ['Employee Name', report.employee.fullName],
    ['Email', report.employee.email],
    ['Department', report.employee.department],
    ['Designation', report.employee.designation],
    ['Status', report.employee.isActive ? 'Active' : 'Inactive'],
    ['Month', report.month],
    ['Timezone', report.timezone],
    ['Days Worked', report.totalDaysWorked],
    ['Monthly Total', report.totalFormatted],
    ['Hourly Rate (LKR)', report.hourlyRate !== null ? report.hourlyRate.toFixed(2) : 'Not set'],
    [
      'Estimated Gross Pay (LKR)',
      report.estimatedGrossPay !== null ? report.estimatedGrossPay.toFixed(2) : 'Not set',
    ],
    ['Pay Note', report.grossPayNote],
    [],
    ['Work Date', 'Check In', 'Check Out', 'Status', 'Duration', 'Closed By', 'Daily Total'],
  ];

  for (const day of report.days) {
    day.sessions.forEach((session, idx) => {
      rows.push([
        day.workDate,
        formatTime(session.checkIn, report.timezone),
        session.checkOut ? formatTime(session.checkOut, report.timezone, day.workDate) : 'Open',
        session.status === 'open' ? 'Open' : 'Closed',
        session.durationFormatted,
        session.closedBy || '',
        idx === day.sessions.length - 1 ? day.totalFormatted : '',
      ]);
    });
  }

  return rows.map((row) => row.map(sanitizeCsvCell).join(',')).join('\r\n');
}

export function buildAttendancePdfBuffer(report) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48, size: 'A4' });
    const chunks = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(18).fillColor('#0f172a').text('Monthly Attendance Report');
    doc.moveDown(0.25);
    doc
      .fontSize(10)
      .fillColor('#64748b')
      .text(`Period: ${report.month}  |  Timezone: ${report.timezone}`);

    doc.moveDown(1);
    doc.fontSize(11).fillColor('#0f172a').text(`${report.employee.fullName} (${report.employee.employeeId || 'N/A'})`);
    doc
      .fontSize(9.5)
      .fillColor('#334155')
      .text(`${report.employee.department} - ${report.employee.designation}  |  ${report.employee.email}`)
      .text(`Account Status: ${report.employee.isActive ? 'Active' : 'Inactive'}`);

    doc.moveDown(0.75);
    doc
      .fontSize(10)
      .fillColor('#0f172a')
      .text(`Days Worked: ${report.totalDaysWorked}    Monthly Total: ${report.totalFormatted}`);

    if (report.hourlyRate !== null) {
      doc
        .moveDown(0.25)
        .text(
          `Hourly Rate: ${formatLkr(report.hourlyRate)}    Estimated Gross Pay: ${formatLkr(report.estimatedGrossPay)}`
        );
      doc.fontSize(8.5).fillColor('#64748b').text(report.grossPayNote);
    }

    doc.moveDown(1);
    doc.strokeColor('#cbd5e1').lineWidth(0.75).moveTo(48, doc.y).lineTo(547, doc.y).stroke();
    doc.moveDown(0.75);

    if (report.days.length === 0) {
      doc.fontSize(10).fillColor('#64748b').text('No attendance sessions recorded for this month.');
    } else {
      for (const day of report.days) {
        if (doc.y > 720) {
          doc.addPage();
        }

        doc
          .fontSize(10)
          .fillColor('#0f172a')
          .text(`${day.workDate}    Daily Total: ${day.totalFormatted}`, { continued: false });

        for (const session of day.sessions) {
          if (doc.y > 745) {
            doc.addPage();
          }
          const checkInText = formatTime(session.checkIn, report.timezone);
          const checkOutText = session.checkOut
            ? formatTime(session.checkOut, report.timezone, day.workDate)
            : 'Open';
          const closedByText =
            session.closedBy === 'deactivation' ? ' (closed on deactivation)' : '';

          doc
            .fontSize(9)
            .fillColor('#334155')
            .text(`   ${checkInText} - ${checkOutText}   |   ${session.durationFormatted}${closedByText}`);
        }
        doc.moveDown(0.45);
      }
    }

    doc.moveDown(0.5);
    doc.strokeColor('#cbd5e1').lineWidth(0.75).moveTo(48, doc.y).lineTo(547, doc.y).stroke();
    doc.moveDown(0.5);
    doc.fontSize(10.5).fillColor('#0f172a').text(`Total Completed Hours: ${report.totalFormatted}`);

    doc.end();
  });
}
