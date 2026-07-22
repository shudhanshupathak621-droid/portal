AuthGuard.require(['admin']);
Layout.render('reports');

let reportData = null;

async function loadReport() {
  const el = document.getElementById('reportContent');
  el.innerHTML = UI.spinner();
  try {
    reportData = await Api.get('/dashboard/performance');
    render();
  } catch (err) {
    el.innerHTML = `<div class="text-danger">${err.message}</div>`;
  }
}

function render() {
  const { sales, operations, claim } = reportData;
  document.getElementById('reportContent').innerHTML = `
    <div class="iop-card mb-3">
      <h6 class="mb-3">Sales Performance</h6>
      <div class="table-responsive"><table class="table table-iop">
        <thead><tr><th>Employee</th><th>Total Requests</th><th>Completed</th><th>Pending</th><th>Rejected</th></tr></thead>
        <tbody>${sales.map(s => `<tr><td>${s.full_name}</td><td>${s.total_requests}</td><td>${s.completed||0}</td><td>${s.pending||0}</td><td>${s.rejected||0}</td></tr>`).join('') || '<tr><td colspan="5" class="text-muted text-center">No sales employees.</td></tr>'}</tbody>
      </table></div>
    </div>
    <div class="iop-card mb-3">
      <h6 class="mb-3">Operations Performance</h6>
      <div class="table-responsive"><table class="table table-iop">
        <thead><tr><th>Employee</th><th>Quotations Prepared</th><th>Completed</th><th>Pending</th></tr></thead>
        <tbody>${operations.map(o => `<tr><td>${o.full_name}</td><td>${o.quotations_prepared}</td><td>${o.completed||0}</td><td>${o.pending||0}</td></tr>`).join('') || '<tr><td colspan="4" class="text-muted text-center">No operations employees.</td></tr>'}</tbody>
      </table></div>
    </div>
    <div class="iop-card">
      <h6 class="mb-3">Claim Team Performance</h6>
      <div class="table-responsive"><table class="table table-iop">
        <thead><tr><th>Employee</th><th>Claims Processed</th><th>Pending</th><th>Settled</th></tr></thead>
        <tbody>${claim.map(c => `<tr><td>${c.full_name}</td><td>${c.claims_processed}</td><td>${c.pending||0}</td><td>${c.settled||0}</td></tr>`).join('') || '<tr><td colspan="4" class="text-muted text-center">No claim team employees.</td></tr>'}</tbody>
      </table></div>
    </div>`;
}

function exportExcel() {
  if (!reportData) return;
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(reportData.sales), 'Sales');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(reportData.operations), 'Operations');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(reportData.claim), 'Claim Team');
  XLSX.writeFile(wb, `performance-report-${new Date().toISOString().slice(0,10)}.xlsx`);
}

function exportPdf() {
  // Simple, dependency-free approach: open a print-friendly view and let the
  // browser's "Save as PDF" handle export - avoids pulling in a heavy PDF lib client-side.
  const printWindow = window.open('', '_blank');
  printWindow.document.write(`
    <html><head><title>Performance Report</title>
    <style>body{font-family:Arial;padding:24px;} table{width:100%;border-collapse:collapse;margin-bottom:24px;} th,td{border:1px solid #ccc;padding:6px 10px;font-size:13px;} h2{margin-top:0;}</style>
    </head><body>${document.getElementById('reportContent').innerHTML}</body></html>`);
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => printWindow.print(), 400);
}

loadReport();
