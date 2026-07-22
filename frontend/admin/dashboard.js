AuthGuard.require(['admin']);
Layout.render('overview');

async function load() {
  try {
    const { cards, charts } = await Api.get('/dashboard/summary');
    renderCards(cards);
    renderBarChart(charts.quotationsByStatus);
    renderPieChart(charts.claimsByStatus);
    renderLineChart(charts.dailyTrend);
  } catch (err) {
    UI.error(err);
  }
}

function renderCards(c) {
  const items = [
    { label: 'Total Employees', value: c.totalEmployees, icon: 'bi-people' },
    { label: 'Total Quotations', value: c.totalQuotations, icon: 'bi-file-earmark-text' },
    { label: 'Total Claims', value: c.totalClaims, icon: 'bi-shield-exclamation' },
    { label: "Today's Requests", value: c.todayRequests, icon: 'bi-calendar-day' },
    { label: 'Monthly Requests', value: c.monthlyRequests, icon: 'bi-calendar-month' },
    { label: 'Pending Quotations', value: c.pendingQuotations, icon: 'bi-hourglass-split' },
    { label: 'Completed Quotations', value: c.completedQuotations, icon: 'bi-check-circle' },
    { label: 'Pending Claims', value: c.pendingClaims, icon: 'bi-hourglass-split' },
    { label: 'Completed Claims', value: c.completedClaims, icon: 'bi-check-circle' }
  ];
  document.getElementById('statCards').innerHTML = items.map(i => `
    <div class="col-md-4 col-lg-3">
      <div class="iop-card">
        <div class="d-flex justify-content-between align-items-start">
          <div><div class="label">${i.label}</div><div class="value">${i.value}</div></div>
          <i class="bi ${i.icon} fs-4 text-primary"></i>
        </div>
      </div>
    </div>`).join('');
}

function renderBarChart(data) {
  const labels = data.map(d => d.status);
  const values = data.map(d => d.count);
  new Chart(document.getElementById('barChart'), {
    type: 'bar',
    data: { labels, datasets: [{ label: 'Quotations', data: values, backgroundColor: '#2451B8' }] },
    options: { responsive: true, plugins: { legend: { display: false } } }
  });
}

function renderPieChart(data) {
  const labels = data.map(d => d.status);
  const values = data.map(d => d.count);
  new Chart(document.getElementById('pieChart'), {
    type: 'pie',
    data: {
      labels, datasets: [{
        data: values,
        backgroundColor: ['#F2A93B','#2451B8','#B02A2A','#5A2FB0','#1E8A47','#A65E00','#6B7686']
      }]
    },
    options: { responsive: true }
  });
}

function renderLineChart(data) {
  const labels = data.map(d => d.day);
  new Chart(document.getElementById('lineChart'), {
    type: 'line',
    data: {
      labels,
      datasets: [
        { label: 'Quotations', data: data.map(d => d.quotations), borderColor: '#2451B8', tension: .3 },
        { label: 'Claims', data: data.map(d => d.claims), borderColor: '#F2A93B', tension: .3 }
      ]
    },
    options: { responsive: true }
  });
}

load();
