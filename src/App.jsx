import React, { useState, useEffect } from 'react';
import { Users, TrendingUp, Target, Activity, CheckCircle2, Calendar, Zap, Search, Download, FileText, ExternalLink, X, Award, BarChart3, Menu, ChevronUp, ChevronDown, Filter } from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  LineChart, Line, AreaChart, Area, ComposedChart, Cell
} from 'recharts';
import { loadBatchData } from './utils/dataLoader';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import Papa from 'papaparse';

function App() {
  const [activeBatch, setActiveBatch] = useState(2027);
  const [activeView, setActiveView] = useState('overview');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [showProfile, setShowProfile] = useState(false);
  const [showDownloadCenter, setShowDownloadCenter] = useState(false);
  const [mcqTestFilter, setMcqTestFilter] = useState('All Tests');
  const [selectedWeekly, setSelectedWeekly] = useState(null);
  const [selectedDaily, setSelectedDaily] = useState(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  
  // Advanced Table States
  const [tableStates, setTableStates] = useState({
    overview: { sort: { key: 'totalScore', dir: 'desc' }, filters: {} },
    weeklyMaster: { sort: { key: 'weeklyTotal', dir: 'desc' }, filters: {} },
    weeklyDeep: { sort: { key: 'score', dir: 'desc' }, filters: {} },
    dailyMaster: { sort: { key: 'dailyTotal', dir: 'desc' }, filters: {} },
    dailyDeep: { sort: { key: 'mark', dir: 'desc' }, filters: {} },
    mcqMaster: { sort: { key: 'avg', dir: 'desc' }, filters: {} },
    mcqLogs: { sort: { key: 'timestamp', dir: 'desc' }, filters: {} },
    mcqDeep: { sort: { key: 'score', dir: 'desc' }, filters: {} }
  });

  const requestSort = (tableId, key) => {
    setTableStates(prev => {
      const current = prev[tableId].sort;
      let nextDir = 'desc';
      if (current.key === key && current.dir === 'desc') nextDir = 'asc';
      return { ...prev, [tableId]: { ...prev[tableId], sort: { key, dir: nextDir } } };
    });
  };

  const setFilter = (tableId, key, value) => {
    setTableStates(prev => ({
      ...prev,
      [tableId]: {
        ...prev[tableId],
        filters: { ...prev[tableId].filters, [key]: value }
      }
    }));
  };

  const getProcessedData = (data, tableId, keyMap = {}) => {
    if (!data) return [];
    const { sort, filters } = tableStates[tableId];
    
    // 1. Filter
    let processed = data.filter(item => {
      return Object.entries(filters).every(([key, value]) => {
        if (!value) return true;
        const itemValue = String(item[key] || '').toLowerCase();
        return itemValue.includes(value.toLowerCase());
      });
    });

    // 2. Sort
    if (sort.key) {
      processed.sort((a, b) => {
        let aVal = a[sort.key];
        let bVal = b[sort.key];
        
        // Handle numeric strings or special cases
        if (typeof aVal === 'string' && !isNaN(aVal) && aVal.trim() !== '') aVal = parseFloat(aVal);
        if (typeof bVal === 'string' && !isNaN(bVal) && bVal.trim() !== '') bVal = parseFloat(bVal);

        if (aVal < bVal) return sort.dir === 'asc' ? -1 : 1;
        if (aVal > bVal) return sort.dir === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return processed;
  };

  const renderSortIcon = (tableId, key) => {
    const { sort } = tableStates[tableId];
    if (sort.key !== key) return <Filter size={12} style={{ opacity: 0.3, marginLeft: '6px' }} />;
    return sort.dir === 'asc' ? <ChevronUp size={14} style={{ color: 'var(--accent-blue)', marginLeft: '6px' }} /> : <ChevronDown size={14} style={{ color: 'var(--accent-blue)', marginLeft: '6px' }} />;
  };

  const renderFilterInput = (tableId, key, placeholder = "Filter...") => (
    <div style={{ marginTop: '8px' }}>
      <input
        type="text"
        placeholder={placeholder}
        value={tableStates[tableId].filters[key] || ''}
        onChange={(e) => setFilter(tableId, key, e.target.value)}
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          padding: '4px 8px',
          fontSize: '0.75rem',
          background: 'rgba(255,255,255,0.05)',
          border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: '4px',
          color: '#fff',
          outline: 'none'
        }}
      />
    </div>
  );
  
  const reportRef = React.useRef(null);
  const studentReportRef = React.useRef(null);

  useEffect(() => {
    let mounted = true;
    const fetchData = async () => {
      setLoading(true);
      setActiveView('overview');
      const res = await loadBatchData(activeBatch);
      if (mounted) {
        setData(res);
        setLoading(false);
        // Reset view states on batch change
        setMcqTestFilter('All Tests');
        setSelectedWeekly(null);
        setSelectedDaily(null);
      }
    };
    fetchData();
    return () => { mounted = false; };
  }, [activeBatch]);

  if (loading || !data) {
    return (
      <div className="loader-container">
        <div className="spinner"></div>
        <p style={{ color: "var(--text-muted)" }}>Loading assessment data for {activeBatch} batch...</p>
      </div>
    );
  }

  const { summaries, weeklyAssessments, dailySummary, classAssessmentDetails, totalStudents, consistencyPercent, studentDetails, eliteAttendanceData, eliteTotalSessions, eliteMCQData } = data;

  const avgMarksAcrossAll = weeklyAssessments.length > 0
    ? weeklyAssessments.reduce((acc, sum) => acc + parseFloat(sum.averageMarks), 0) / weeklyAssessments.length
    : 0;
  const participationAcrossAll = weeklyAssessments.length > 0
    ? weeklyAssessments.reduce((acc, sum) => acc + sum.participationCount, 0) / weeklyAssessments.length
    : 0;
  const avgAttendancePercent = totalStudents > 0 ? ((participationAcrossAll / totalStudents) * 100).toFixed(1) : 0;

  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'weekly', label: 'Weekly Assessment' },
    { id: 'daily', label: 'Daily Coding' },
    ...(activeBatch === 2028 ? [{ id: 'class', label: 'Class Assessment' }] : []),
    ...(activeBatch === '2027-ELITE' ? [
      { id: 'attendance', label: '📋 Class Attendance' },
      { id: 'mcq', label: '📊 Daily MCQ Test' }
    ] : []),
  ];

  const handleExportCSV = () => {
    if (!studentDetails) return;
    
    const weeklyLabels = weeklyAssessments.map(w => w.label);
    const classDates = classAssessmentDetails.map(c => c.label);
    
    const headers = [
      'Rank', 'Name', 'ID', 'Overall Total Score', 'Weekly Tests Attended', 'Daily Problems Solved',
      ...weeklyLabels.map(l => `Weekly: ${l}`),
      ...classDates.map(d => `Class: ${d}`)
    ];

    const rows = studentDetails.map((s, i) => {
      const weeklyScores = weeklyLabels.map(l => s.weeklyScores[l] || 0);
      const classScores = classDates.map(d => s.classScores?.[d] || 0);
      
      return [
        i + 1, s.name, s.id, s.totalScore, s.weeklyTaken, s.dailyTaken,
        ...weeklyScores,
        ...classScores
      ];
    });
    
    const csvRows = [headers, ...rows].map(row => 
      row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(",")
    );
    const csvString = csvRows.join("\n");
    
    const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `SEEDIT_Batch_${activeBatch}_Full_Report.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setShowDownloadCenter(false);
  };

  const handleExportPDF = async (targetRef, fileName) => {
    if (!targetRef.current) return;
    const canvas = await html2canvas(targetRef.current, {
      backgroundColor: '#0d0f17',
      scale: 2
    });
    const imgData = canvas.toDataURL('image/png');
    const pdf = new jsPDF('p', 'mm', 'a4');
    const imgProps = pdf.getImageProperties(imgData);
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
    
    pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
    pdf.save(`iPortal_Batch_${activeBatch}_${fileName}.pdf`);
    setShowDownloadCenter(false);
  };

  const exportToCSV = (data, filename) => {
    if (!data || data.length === 0) return;
    const csv = Papa.unparse(data);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `${filename}_${activeBatch}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportStudentPDF = async () => {
    if (!selectedStudent) return;
    await handleExportPDF(studentReportRef, `Student_${selectedStudent.id}_Report`);
  };

  const filteredStudents = studentDetails.filter(s => 
    s.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    s.id.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const openStudentProfile = (student) => {
    setSelectedStudent(student);
    setShowProfile(true);
  };

  const dashboardLinks = {
    daily: "https://docs.google.com/spreadsheets/d/195vil_JVmmPeX_bqU3qpmIFnIgQMi_dwmcEgG-Xc7SE/edit?usp=sharing",
    weekly2k27: "https://docs.google.com/spreadsheets/d/1oFTFPJe1biukIW4DDl96SvP0r1MFKKEFWKDkBKh4cXM/edit?usp=drivesdk",
    weekly2k28: "https://docs.google.com/spreadsheets/d/1gJ_nHwf_fxz34w1UDHNRfS6Pec2Aa77k9LvEVZ7M-QM/edit?usp=drivesdk",
    class2k28: "https://docs.google.com/spreadsheets/d/10fJvwIOkHbd087S_5i6GE7cvAY4PzX72u9C5sxP4qw0/edit?usp=sharing",
    attendance2k26: "https://docs.google.com/spreadsheets/d/1a7Xl61NA7pNLTPBxqf88m0IcHL63lodVD70VS3k7t9U/edit?usp=sharing",
    attendanceElite2k27: "https://docs.google.com/spreadsheets/d/11FuwHi9B7t8qLum37jxvHKWmNr0zdc1XUizA7l8FlIQ/edit?usp=sharing",
    attendance2k28: "https://docs.google.com/spreadsheets/d/1W5vkcq592V9mfesp22kR3BUtrTEletTIJhw97WIdmhg/edit?usp=sharing",
    postCollege2k27: "https://docs.google.com/spreadsheets/d/17GRDzTDmGRIUyw_wiiev4Z5jSFbRjVX-pCFBnVzfeBo/edit?usp=sharing",
    syllabus: "#", // Placeholder as no link provided
    tracker: "#"    // Placeholder as no link provided
  };

  const renderOverview = () => (
    <>
      <div className="metrics-grid">
        <div className="metric-card">
          <div className="metric-header"><span>Total Unique Students</span><Users size={18} /></div>
          <div className="metric-value">{totalStudents}</div>
        </div>
        <div className="metric-card">
          <div className="metric-header"><span>Avg Participation / Weekly Test</span><Activity size={18} /></div>
          <div className="metric-value">
            {Math.round(participationAcrossAll)}
            <span className="metric-trend">{avgAttendancePercent}% Attendance</span>
          </div>
        </div>
        <div className="metric-card">
          <div className="metric-header"><span>Overall Average Marks</span><TrendingUp size={18} /></div>
          <div className="metric-value">{avgMarksAcrossAll.toFixed(1)}</div>
        </div>
        <div className="metric-card">
          <div className="metric-header"><span>{activeBatch === '2027-ELITE' ? 'Elite Batch Attendance' : 'High Consistency Rate'}</span><CheckCircle2 size={18} /></div>
          <div className="metric-value">
            {consistencyPercent}%
            <span className="metric-trend" style={{background: "rgba(139,92,246,0.1)", color: "#c4b5fd"}}>
              {activeBatch === '2027-ELITE' ? 'Sheet Avg' : 'Attended All'}
            </span>
          </div>
        </div>
      </div>

      <div className="charts-grid">
        <div className="chart-card">
          <h2 className="chart-header">Weekly Assessment Averages</h2>
          <div style={{ width: '100%', height: 300 }}>
            <ResponsiveContainer>
              <AreaChart data={weeklyAssessments} margin={{ top: 10, right: 30, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorPv" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.8}/>
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis dataKey="label" stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ backgroundColor: 'rgba(30,33,48,0.9)', border: 'none', borderRadius: '8px', color: '#fff' }} />
                <Area type="monotone" dataKey="averageMarks" stroke="#3b82f6" fillOpacity={1} fill="url(#colorPv)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="chart-card">
          <h2 className="chart-header">Participation Flow</h2>
          <div style={{ width: '100%', height: 300 }}>
            <ResponsiveContainer>
              <BarChart data={weeklyAssessments} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis dataKey="label" stroke="#94a3b8" fontSize={12} tickFormatter={(val) => val.split(' ')[0]} tickLine={false} axisLine={false} />
                <YAxis stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip cursor={{fill: 'rgba(255,255,255,0.05)'}} contentStyle={{ backgroundColor: 'rgba(30,33,48,0.9)', border: 'none', borderRadius: '8px', color: '#fff' }} />
                <Bar dataKey="participationCount" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="data-table-container">
        <div className="table-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h2 className="table-title" style={{ margin: 0 }}>Individual Performance Log</h2>
          <button 
            onClick={() => exportToCSV(
              getProcessedData(studentDetails, 'overview').map((s, idx) => ({
                Rank: idx + 1,
                Name: s.name,
                RollNo: s.rollNo || s.id,
                Aggregated_Score: s.totalScore,
                Weekly_Tests: s.weeklyTaken,
                Daily_Sessions: s.dailyTaken,
                Branch: s.branch || 'N/A'
              })),
              'Overview_Performance_Log'
            )}
            style={{ 
              padding: '6px 12px', 
              fontSize: '0.8rem', 
              borderRadius: '6px', 
              background: 'rgba(59,130,246,0.1)', 
              border: '1px solid rgba(59,130,246,0.2)',
              color: 'var(--accent-blue)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <Download size={14} /> Export Table
          </button>
        </div>
        <div style={{ overflowX: 'auto', maxHeight: '500px' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th onClick={() => requestSort('overview', 'totalScore')} style={{ cursor: 'pointer' }}>
                  Rank {renderSortIcon('overview', 'totalScore')}
                </th>
                <th onClick={() => requestSort('overview', 'name')} style={{ cursor: 'pointer' }}>
                  Student Name / Info {renderSortIcon('overview', 'name')}
                  {renderFilterInput('overview', 'name', 'Search Name')}
                </th>
                <th onClick={() => requestSort('overview', 'id')} style={{ cursor: 'pointer' }}>
                  ID / Roll No {renderSortIcon('overview', 'id')}
                  {renderFilterInput('overview', 'id', 'Search ID')}
                </th>
                {activeBatch === '2027-ELITE' && (
                  <th onClick={() => requestSort('overview', 'attendancePct')} style={{ cursor: 'pointer' }}>
                    Attendance {renderSortIcon('overview', 'attendancePct')}
                  </th>
                )}
                <th onClick={() => requestSort('overview', 'weeklyTaken')} style={{ cursor: 'pointer' }}>
                  Weekly Tests {renderSortIcon('overview', 'weeklyTaken')}
                </th>
                <th onClick={() => requestSort('overview', 'dailyTaken')} style={{ cursor: 'pointer' }}>
                  Daily Sessions {renderSortIcon('overview', 'dailyTaken')}
                </th>
                <th onClick={() => requestSort('overview', 'totalScore')} style={{ cursor: 'pointer', textAlign: 'right' }}>
                  Total Score {renderSortIcon('overview', 'totalScore')}
                </th>
              </tr>
            </thead>
            <tbody>
              {getProcessedData(studentDetails, 'overview').map((s, idx) => (
                <tr key={s.id} onClick={() => openStudentProfile(s)} style={{ cursor: 'pointer' }}>
                  <td>#{studentDetails.findIndex(sd => sd.id === s.id) + 1}</td>
                  <td style={{ fontWeight: 600 }}>{s.name}</td>
                  <td style={{ fontSize: '0.85rem' }}>{s.rollNo || s.id}</td>
                  {activeBatch === '2027-ELITE' && (
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontWeight: 600, color: 'var(--accent-purple)' }}>{s.attendancePct}%</span>
                      </div>
                    </td>
                  )}
                  <td>{s.weeklyTaken}</td>
                  <td>{s.dailyTaken}</td>
                  <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--accent-blue)' }}>{s.totalScore}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ padding: '16px 24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.9rem', borderTop: '1px solid var(--border-color)' }}>
          {searchQuery ? `Found ${filteredStudents.length} matches.` : `Showing all ${studentDetails.length} performers.`}
        </div>
      </div>
    </>
  );

  const renderWeeklyView = () => (
    <div style={{ animation: 'fadeIn 0.5s ease-out' }}>
      <div className="view-header" style={{ marginBottom: '24px' }}>
        <h2 className="section-title">Weekly Assessment Performance</h2>
        <p className="section-subtitle" style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Comprehensive tracking of weekly technical evaluations</p>
      </div>

      {!selectedWeekly && (
        <div className="charts-grid" style={{ gridTemplateColumns: '1fr', marginBottom: '32px' }}>
          <div className="chart-card">
            <h2 className="chart-header">Participation & Average Marks Overview</h2>
            <div style={{ width: '100%', height: 350 }}>
              <ResponsiveContainer>
                <ComposedChart data={weeklyAssessments} margin={{ top: 10, right: 30, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis dataKey="label" stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis yAxisId="left" stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis yAxisId="right" orientation="right" stroke="#3b82f6" fontSize={12} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={{ backgroundColor: 'rgba(30,33,48,0.9)', border: 'none', borderRadius: '8px', color: '#fff' }} />
                  <Legend />
                  <Bar yAxisId="left" dataKey="participationCount" name="Participation" fill="#8b5cf6" radius={[4, 4, 0, 0]} barSize={40} />
                  <Line yAxisId="right" type="monotone" dataKey="averageMarks" name="Avg Marks" stroke="#3b82f6" strokeWidth={3} dot={{r:4, fill:'#3b82f6'}} activeDot={{ r: 6 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {selectedWeekly ? (
        <div className="weekly-deep-dive" style={{ animation: 'fadeIn 0.3s ease' }}>
          <div className="deep-dive-actions" style={{ marginBottom: '24px', display: 'flex', gap: '12px' }}>
            <button 
              onClick={() => setSelectedWeekly(null)}
              style={{ 
                padding: '8px 16px', 
                borderRadius: '8px', 
                background: 'rgba(255,255,255,0.05)', 
                border: '1px solid var(--border-color)',
                color: '#fff',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                flex: '0 0 auto'
              }}
            >
              <Zap size={16} /> Back to Catalog
            </button>
          </div>

          <div className="charts-grid" style={{ marginBottom: '24px' }}>
            <div className="chart-card" style={{ gridColumn: 'span 2' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <h2 className="chart-header" style={{ margin: 0 }}>{selectedWeekly} — Student Rankings</h2>
                <button 
                  onClick={() => exportToCSV(
                    getProcessedData(
                      studentDetails
                        .filter(s => s.weeklyScores && s.weeklyScores[selectedWeekly] !== undefined)
                        .map(s => ({ ...s, score: s.weeklyScores[selectedWeekly] })),
                      'weeklyDeep'
                    ).map((s, idx) => ({
                      Rank: idx + 1,
                      Name: s.name,
                      RollNo: s.rollNo,
                      Score: s.score
                    })),
                    `Weekly_Assessment_${selectedWeekly.replace(/\s+/g, '_')}`
                  )}
                  style={{ 
                    padding: '6px 12px', 
                    fontSize: '0.8rem', 
                    borderRadius: '6px', 
                    background: 'rgba(59,130,246,0.1)', 
                    border: '1px solid rgba(59,130,246,0.2)',
                    color: 'var(--accent-blue)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <Download size={14} /> Export Report
                </button>
              </div>
              <div className="table-wrapper" style={{ maxHeight: '500px', overflowY: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th onClick={() => requestSort('weeklyDeep', 'score')} style={{ cursor: 'pointer' }}>
                        Rank {renderSortIcon('weeklyDeep', 'score')}
                      </th>
                      <th onClick={() => requestSort('weeklyDeep', 'name')} style={{ cursor: 'pointer' }}>
                        Student Name {renderSortIcon('weeklyDeep', 'name')}
                        {renderFilterInput('weeklyDeep', 'name', 'Search Name')}
                      </th>
                      <th onClick={() => requestSort('weeklyDeep', 'rollNo')} style={{ cursor: 'pointer' }}>
                        Roll No {renderSortIcon('weeklyDeep', 'rollNo')}
                        {renderFilterInput('weeklyDeep', 'rollNo', 'Search ID')}
                      </th>
                      <th onClick={() => requestSort('weeklyDeep', 'score')} style={{ cursor: 'pointer', textAlign: 'right' }}>
                        Score {renderSortIcon('weeklyDeep', 'score')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {getProcessedData(
                      studentDetails
                        .filter(s => s.weeklyScores && s.weeklyScores[selectedWeekly] !== undefined)
                        .map(s => ({ ...s, score: s.weeklyScores[selectedWeekly] })),
                      'weeklyDeep'
                    ).map((s, idx) => (
                      <tr key={s.id} onClick={() => openStudentProfile(s)} style={{ cursor: 'pointer' }}>
                        <td style={{ color: idx < 3 ? '#fbbf24' : 'inherit', fontWeight: idx < 3 ? 'bold' : 'normal' }}>#{idx + 1}</td>
                        <td style={{ fontWeight: 600 }}>{s.name}</td>
                        <td style={{ fontSize: '0.85rem' }}>{s.rollNo}</td>
                        <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--accent-blue)' }}>{s.score}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="cards-grid" style={{ 
            display: 'grid', 
            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', 
            gap: '20px', 
            marginBottom: '32px' 
          }}>
            {weeklyAssessments.map(wa => (
              <div 
                key={wa.label} 
                className="card" 
                onClick={() => setSelectedWeekly(wa.label)}
                style={{ 
                  cursor: 'pointer', 
                  padding: '24px', 
                  border: '1px solid rgba(255,255,255,0.05)',
                  transition: 'all 0.3s ease',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'translateY(-5px)';
                  e.currentTarget.style.borderColor = 'var(--accent-blue)';
                  e.currentTarget.style.background = 'rgba(59,130,246,0.02)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'translateY(0)';
                  e.currentTarget.style.borderColor = 'rgba(255,255,255,0.05)';
                  e.currentTarget.style.background = 'transparent';
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div style={{ background: 'rgba(139,92,246,0.1)', padding: '8px', borderRadius: '8px' }}>
                    <Target size={20} color="#8b5cf6" />
                  </div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--success)' }}>
                    Max: {wa.maxMarks}
                  </div>
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>{wa.label}</h3>
                  <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ display:'flex', justifyContent:'space-between', fontSize:'0.85rem', color:'var(--text-muted)' }}>
                      <span>Participation</span>
                      <span style={{ color:'#fff', fontWeight:600 }}>{wa.participationCount}</span>
                    </div>
                    <div style={{ display:'flex', justifyContent:'space-between', fontSize:'0.85rem', color:'var(--text-muted)' }}>
                      <span>Avg Marks</span>
                      <span style={{ color:'var(--accent-blue)', fontWeight:600 }}>{wa.averageMarks}</span>
                    </div>
                  </div>
                </div>
                <div style={{ 
                  marginTop: 'auto', 
                  paddingTop: '12px', 
                  borderTop: '1px solid rgba(255,255,255,0.05)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '0.8rem',
                  color: 'var(--text-muted)'
                }}>
                  <span>View Student List</span>
                  <TrendingUp size={14} />
                </div>
              </div>
            ))}
          </div>

          <div className="card" style={{ marginBottom: '24px' }}>
            <div className="card-header-row" style={{ padding: '20px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0 }}>Master Weekly Scoreboard</h3>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Aggregated performance across all sessions</span>
              </div>
              <button 
                onClick={() => exportToCSV(
                  getProcessedData(
                    studentDetails.map(s => ({ 
                      ...s, 
                      weeklyTotal: Object.values(s.weeklyScores || {}).reduce((a, b) => a + b, 0) 
                    })),
                    'weeklyMaster'
                  ).map((s, idx) => ({
                    Rank: idx + 1,
                    Name: s.name,
                    RollNo: s.rollNo,
                    Tests_Attended: `${s.weeklyTaken}/${weeklyAssessments.length}`,
                    Cumulative_Score: s.weeklyTotal
                  })),
                  'Master_Weekly_Scoreboard'
                )}
                style={{ 
                  padding: '8px 16px', 
                  borderRadius: '8px', 
                  background: 'var(--accent-blue)', 
                  border: 'none',
                  color: '#fff',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontWeight: '600',
                  fontSize: '0.9rem'
                }}
              >
                <Download size={16} /> Export CSV
              </button>
            </div>
            <div className="table-wrapper" style={{ maxHeight: '400px', overflowY: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th onClick={() => requestSort('weeklyMaster', 'weeklyTotal')} style={{ cursor: 'pointer' }}>
                      Rank {renderSortIcon('weeklyMaster', 'weeklyTotal')}
                    </th>
                    <th onClick={() => requestSort('weeklyMaster', 'name')} style={{ cursor: 'pointer' }}>
                      Student Name {renderSortIcon('weeklyMaster', 'name')}
                      {renderFilterInput('weeklyMaster', 'name', 'Search Name')}
                    </th>
                    <th onClick={() => requestSort('weeklyMaster', 'rollNo')} style={{ cursor: 'pointer' }}>
                      Roll No {renderSortIcon('weeklyMaster', 'rollNo')}
                      {renderFilterInput('weeklyMaster', 'rollNo', 'Search ID')}
                    </th>
                    <th onClick={() => requestSort('weeklyMaster', 'weeklyTaken')} style={{ cursor: 'pointer' }}>
                      Tests {renderSortIcon('weeklyMaster', 'weeklyTaken')}
                    </th>
                    <th onClick={() => requestSort('weeklyMaster', 'weeklyTotal')} style={{ cursor: 'pointer', textAlign: 'right' }}>
                      Total {renderSortIcon('weeklyMaster', 'weeklyTotal')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {getProcessedData(
                    studentDetails.map(s => ({ 
                      ...s, 
                      weeklyTotal: Object.values(s.weeklyScores || {}).reduce((a, b) => a + b, 0) 
                    })),
                    'weeklyMaster'
                  ).map((s, idx) => (
                    <tr key={s.id} onClick={() => openStudentProfile(s)} style={{ cursor: 'pointer' }}>
                      <td style={{ color: idx < 3 ? '#fbbf24' : 'inherit', fontWeight: idx < 3 ? 'bold' : 'normal' }}>#{idx + 1}</td>
                      <td style={{ fontWeight: 600 }}>{s.name}</td>
                      <td style={{ fontSize: '0.85rem' }}>{s.rollNo}</td>
                      <td>{s.weeklyTaken} / {weeklyAssessments.length}</td>
                      <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--success)' }}>{s.weeklyTotal}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );

  const renderDailyView = () => (
    <div style={{ animation: 'fadeIn 0.5s ease-out' }}>
      <div className="view-header" style={{ marginBottom: '24px' }}>
        <h2 className="section-title">Daily Coding Intelligence</h2>
        <p className="section-subtitle" style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Consistent tracking of daily problem solving progress</p>
      </div>

      <div className="metrics-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', marginBottom: '24px' }}>
        <div className="metric-card">
          <div className="metric-header"><span>Average Daily Participation</span><Users size={18} /></div>
          <div className="metric-value">
            {dailySummary.length > 0 ? Math.round(dailySummary.reduce((a, s) => a + s.participationCount, 0) / dailySummary.length) : 0}
            <span className="metric-trend">Students/Day</span>
          </div>
        </div>
        <div className="metric-card">
          <div className="metric-header"><span>Average Daily Marks</span><Activity size={18} /></div>
          <div className="metric-value">
            {dailySummary.length > 0 ? (dailySummary.reduce((a, s) => a + parseFloat(s.averageMarks), 0) / dailySummary.length).toFixed(1) : 0}
          </div>
        </div>
      </div>

      {selectedDaily ? (
        <div className="daily-deep-dive" style={{ animation: 'fadeIn 0.3s ease' }}>
          <div className="deep-dive-actions" style={{ marginBottom: '24px', display: 'flex', gap: '12px' }}>
            <button 
              onClick={() => setSelectedDaily(null)}
              style={{ 
                padding: '8px 16px', 
                borderRadius: '8px', 
                background: 'rgba(255,255,255,0.05)', 
                border: '1px solid var(--border-color)',
                color: '#fff',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                flex: '0 0 auto'
              }}
            >
              <Zap size={16} /> Back to Catalog
            </button>
          </div>

          <div className="charts-grid" style={{ marginBottom: '24px' }}>
            <div className="chart-card" style={{ gridColumn: 'span 2' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <h2 className="chart-header" style={{ margin: 0 }}>{selectedDaily} — Performance Details</h2>
                <button 
                  onClick={() => exportToCSV(
                    getProcessedData(
                      studentDetails
                        .filter(s => s.dailyScores && s.dailyScores.some(ds => ds.date === selectedDaily))
                        .map(s => {
                          const scoreObj = s.dailyScores.find(ds => ds.date === selectedDaily);
                          return { ...s, ...scoreObj };
                        }),
                      'dailyDeep'
                    ).map((s, idx) => ({
                      Rank: idx + 1,
                      Name: s.name,
                      RollNo: s.rollNo,
                      Problem: s.problem || 'N/A',
                      Mark: s.mark
                    })),
                    `Daily_Report_${selectedDaily.replace(/\s+/g, '_')}`
                  )}
                  style={{ 
                    padding: '6px 12px', 
                    fontSize: '0.8rem', 
                    borderRadius: '6px', 
                    background: 'rgba(59,130,246,0.1)', 
                    border: '1px solid rgba(59,130,246,0.2)',
                    color: 'var(--accent-blue)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <Download size={14} /> Export Report
                </button>
              </div>
              <div className="table-wrapper" style={{ maxHeight: '500px', overflowY: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th onClick={() => requestSort('dailyDeep', 'mark')} style={{ cursor: 'pointer' }}>
                        Rank {renderSortIcon('dailyDeep', 'mark')}
                      </th>
                      <th onClick={() => requestSort('dailyDeep', 'name')} style={{ cursor: 'pointer' }}>
                        Student Name {renderSortIcon('dailyDeep', 'name')}
                        {renderFilterInput('dailyDeep', 'name', 'Search Name')}
                      </th>
                      <th onClick={() => requestSort('dailyDeep', 'rollNo')} style={{ cursor: 'pointer' }}>
                        Roll No {renderSortIcon('dailyDeep', 'rollNo')}
                        {renderFilterInput('dailyDeep', 'rollNo', 'Search ID')}
                      </th>
                      <th onClick={() => requestSort('dailyDeep', 'problem')} style={{ cursor: 'pointer' }}>
                        Problem {renderSortIcon('dailyDeep', 'problem')}
                      </th>
                      <th onClick={() => requestSort('dailyDeep', 'mark')} style={{ cursor: 'pointer', textAlign: 'right' }}>
                        Mark {renderSortIcon('dailyDeep', 'mark')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {getProcessedData(
                      studentDetails
                        .filter(s => s.dailyScores && s.dailyScores.some(ds => ds.date === selectedDaily))
                        .map(s => {
                          const scoreObj = s.dailyScores.find(ds => ds.date === selectedDaily);
                          return { ...s, ...scoreObj };
                        }),
                      'dailyDeep'
                    ).map((s, idx) => (
                      <tr key={s.id} onClick={() => openStudentProfile(s)} style={{ cursor: 'pointer' }}>
                        <td style={{ color: idx < 3 ? '#fbbf24' : 'inherit', fontWeight: idx < 3 ? 'bold' : 'normal' }}>#{idx + 1}</td>
                        <td style={{ fontWeight: 600 }}>{s.name}</td>
                        <td style={{ fontSize: '0.85rem' }}>{s.rollNo}</td>
                        <td style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>{s.problem || 'N/A'}</td>
                        <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--success)' }}>{s.mark}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <>
          {dailySummary.length > 0 && (
            <div className="charts-grid" style={{ gridTemplateColumns: '1fr', marginBottom: '32px' }}>
              <div className="chart-card">
                <h2 className="chart-header">Historical Participation & Problem Count</h2>
                <div style={{ width: '100%', height: 350 }}>
                  <ResponsiveContainer>
                    <LineChart data={dailySummary} margin={{ top: 10, right: 30, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                      <XAxis dataKey="date" stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                      <YAxis yAxisId="left" stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                      <YAxis yAxisId="right" orientation="right" stroke="#8b5cf6" fontSize={12} tickLine={false} axisLine={false} />
                      <Tooltip contentStyle={{ backgroundColor: 'rgba(30,33,48,0.9)', border: 'none', borderRadius: '8px', color: '#fff' }} />
                      <Legend />
                      <Line yAxisId="left" type="monotone" name="Participation" dataKey="participationCount" stroke="#3b82f6" strokeWidth={3} dot={{r:4, fill:'#3b82f6'}} activeDot={{ r: 6 }} />
                      <Line yAxisId="right" type="step" name="Problems Given" dataKey="problemCount" stroke="#8b5cf6" strokeWidth={2} dot={false} strokeDasharray="5 5" />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          <div className="cards-grid" style={{ 
            display: 'grid', 
            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', 
            gap: '20px', 
            marginBottom: '32px' 
          }}>
            {dailySummary.map(day => (
              <div 
                key={day.date} 
                className="card" 
                onClick={() => setSelectedDaily(day.date)}
                style={{ 
                  cursor: 'pointer', 
                  padding: '24px', 
                  border: '1px solid rgba(255,255,255,0.05)',
                  transition: 'all 0.3s ease',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'translateY(-5px)';
                  e.currentTarget.style.borderColor = 'var(--accent-blue)';
                  e.currentTarget.style.background = 'rgba(59,130,246,0.02)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'translateY(0)';
                  e.currentTarget.style.borderColor = 'rgba(255,255,255,0.05)';
                  e.currentTarget.style.background = 'transparent';
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div style={{ background: 'rgba(59,130,246,0.1)', padding: '8px', borderRadius: '8px' }}>
                    <Calendar size={20} color="var(--accent-blue)" />
                  </div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                    {day.problemCount} Problems
                  </div>
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>{day.date}</h3>
                  <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ display:'flex', justifyContent:'space-between', fontSize:'0.85rem', color:'var(--text-muted)' }}>
                      <span>Participation</span>
                      <span style={{ color:'#fff', fontWeight:600 }}>{day.participationCount}</span>
                    </div>
                    <div style={{ display:'flex', justifyContent:'space-between', fontSize:'0.85rem', color:'var(--text-muted)' }}>
                      <span>Avg Marks</span>
                      <span style={{ color:'var(--success)', fontWeight:600 }}>{day.averageMarks}</span>
                    </div>
                  </div>
                </div>
                <div style={{ 
                  marginTop: 'auto', 
                  paddingTop: '12px', 
                  borderTop: '1px solid rgba(255,255,255,0.05)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '0.8rem',
                  color: 'var(--text-muted)'
                }}>
                  <span>View Details</span>
                  <TrendingUp size={14} />
                </div>
              </div>
            ))}
          </div>

          <div className="card" style={{ marginBottom: '24px' }}>
            <div className="card-header-row" style={{ padding: '20px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0 }}>Master Daily Scoreboard</h3>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Aggregated daily coding points</span>
              </div>
              <button 
                onClick={() => exportToCSV(
                  getProcessedData(
                    studentDetails.map(s => ({ 
                      ...s, 
                      dailyTotal: (s.dailyScores || []).reduce((a, b) => a + b.mark, 0) 
                    })),
                    'dailyMaster'
                  ).map((s, idx) => ({
                    Rank: idx + 1,
                    Name: s.name,
                    RollNo: s.rollNo,
                    Sessions: s.dailyTaken,
                    Total_Points: s.dailyTotal
                  })),
                  'Daily_Master_Scoreboard'
                )}
                style={{ 
                  padding: '8px 16px', 
                  borderRadius: '8px', 
                  background: 'var(--accent-blue)', 
                  border: 'none',
                  color: '#fff',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontWeight: '600',
                  fontSize: '0.9rem'
                }}
              >
                <Download size={16} /> Export CSV
              </button>
            </div>
            <div className="table-wrapper" style={{ maxHeight: '400px', overflowY: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th onClick={() => requestSort('dailyMaster', 'dailyTotal')} style={{ cursor: 'pointer' }}>
                      Rank {renderSortIcon('dailyMaster', 'dailyTotal')}
                    </th>
                    <th onClick={() => requestSort('dailyMaster', 'name')} style={{ cursor: 'pointer' }}>
                      Student Name {renderSortIcon('dailyMaster', 'name')}
                      {renderFilterInput('dailyMaster', 'name', 'Search Name')}
                    </th>
                    <th onClick={() => requestSort('dailyMaster', 'rollNo')} style={{ cursor: 'pointer' }}>
                      Roll No {renderSortIcon('dailyMaster', 'rollNo')}
                      {renderFilterInput('dailyMaster', 'rollNo', 'Search ID')}
                    </th>
                    <th onClick={() => requestSort('dailyMaster', 'dailyTaken')} style={{ cursor: 'pointer' }}>
                      Sessions {renderSortIcon('dailyMaster', 'dailyTaken')}
                    </th>
                    <th onClick={() => requestSort('dailyMaster', 'dailyTotal')} style={{ cursor: 'pointer', textAlign: 'right' }}>
                      Total {renderSortIcon('dailyMaster', 'dailyTotal')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {getProcessedData(
                    studentDetails.map(s => ({ 
                      ...s, 
                      dailyTotal: (s.dailyScores || []).reduce((a, b) => a + b.mark, 0) 
                    })),
                    'dailyMaster'
                  ).map((s, idx) => (
                    <tr key={s.id} onClick={() => openStudentProfile(s)} style={{ cursor: 'pointer' }}>
                      <td style={{ color: idx < 3 ? '#fbbf24' : 'inherit', fontWeight: idx < 3 ? 'bold' : 'normal' }}>#{idx + 1}</td>
                      <td style={{ fontWeight: 600 }}>{s.name}</td>
                      <td style={{ fontSize: '0.85rem' }}>{s.rollNo}</td>
                      <td>{s.dailyTaken}</td>
                      <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--accent-blue)' }}>{s.dailyTotal}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
      {dailySummary.length === 0 && (
        <p style={{ color:'var(--text-muted)', textAlign:'center', padding:'40px' }}>No daily coding data available for this batch.</p>
      )}
    </div>
  );

  const renderClassView = () => (
    <div>
      <div style={{ marginBottom: '20px' }}>
        <h2 className="table-title" style={{ marginBottom: '8px' }}>Class Assessment — Date-wise Breakdown</h2>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
          Each card represents one class session. Attendance (participation) is counted if a mark was recorded (including 0).
        </p>
      </div>
      {classAssessmentDetails.length > 0 && (
        <div className="charts-grid" style={{ gridTemplateColumns: '1fr', marginBottom: '24px' }}>
          <div className="chart-card">
            <h2 className="chart-header">Class Attendance & Average Marks</h2>
            <div style={{ width: '100%', height: 350 }}>
              <ResponsiveContainer>
                <ComposedChart data={classAssessmentDetails} margin={{ top: 10, right: 30, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis dataKey="label" stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis yAxisId="left" stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis yAxisId="right" orientation="right" stroke="#3b82f6" fontSize={12} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={{ backgroundColor: 'rgba(30,33,48,0.9)', border: 'none', borderRadius: '8px', color: '#fff' }} />
                  <Legend />
                  <Bar yAxisId="left" dataKey="participationCount" name="Attendance" fill="#10b981" radius={[4, 4, 0, 0]} barSize={40} />
                  <Line yAxisId="right" type="monotone" dataKey="averageMarks" name="Avg Marks" stroke="#3b82f6" strokeWidth={3} dot={{r:4, fill:'#3b82f6'}} activeDot={{ r: 6 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      <div className="metrics-grid">
        {classAssessmentDetails.map(ca => (
          <div key={ca.label} className="metric-card">
            <div className="metric-header" style={{ color: 'var(--text-main)', fontSize: '1.05rem' }}>
              <span>{ca.label}</span><Calendar size={18} />
            </div>
            <div style={{ display:'flex', justifyContent:'space-between', fontSize:'0.9rem', color:'var(--text-muted)' }}>
              <span>Attendance</span>
              <span style={{ color:'var(--text-main)', fontWeight:600 }}>{ca.participationCount}</span>
            </div>
            <div style={{ display:'flex', justifyContent:'space-between', fontSize:'0.9rem', color:'var(--text-muted)' }}>
              <span>Average Marks</span>
              <span style={{ color:'var(--accent-blue)', fontWeight:600 }}>{ca.averageMarks}</span>
            </div>
            <div style={{ display:'flex', justifyContent:'space-between', fontSize:'0.9rem', color:'var(--text-muted)' }}>
              <span>Highest Marks</span>
              <span style={{ color:'var(--success)', fontWeight:600 }}>{ca.maxMarks}</span>
            </div>
          </div>
        ))}
      </div>
      {classAssessmentDetails.length === 0 && (
        <p style={{ color:'var(--text-muted)', textAlign:'center', padding:'40px' }}>No class assessment data available.</p>
      )}
    </div>
  );

  const renderAttendanceView = () => {
    const students = eliteAttendanceData || [];
    const totalSessions = eliteTotalSessions || 48;
    const avgPct = students.length > 0
      ? (students.reduce((acc, s) => acc + s.present, 0) / students.length / totalSessions * 100).toFixed(1)
      : '0';
    const above75 = students.filter(s => (s.present / totalSessions) * 100 >= 75).length;
    const below75 = students.filter(s => (s.present / totalSessions) * 100 < 75).length;

    return (
      <div>
        {/* Summary cards */}
        <div className="metrics-grid" style={{ marginBottom: '24px' }}>
          <div className="metric-card">
            <div className="metric-header"><span>Elite Students</span><Users size={18} /></div>
            <div className="metric-value">{students.length}</div>
          </div>
          <div className="metric-card">
            <div className="metric-header"><span>Avg Attendance</span><Activity size={18} /></div>
            <div className="metric-value">{avgPct}%</div>
          </div>
          <div className="metric-card">
            <div className="metric-header"><span>≥75% Attendance</span><CheckCircle2 size={18} /></div>
            <div className="metric-value" style={{ color: 'var(--success)' }}>{above75}</div>
          </div>
          <div className="metric-card">
            <div className="metric-header"><span>&lt;75% Attendance</span><TrendingUp size={18} /></div>
            <div className="metric-value" style={{ color: '#f87171' }}>{below75}</div>
          </div>
        </div>

        {/* Chart */}
        <div className="chart-card" style={{ marginBottom: '24px' }}>
          <h2 className="chart-header">Attendance Distribution (Total Sessions: {totalSessions})</h2>
          <div style={{ width: '100%', height: 320 }}>
            <ResponsiveContainer>
              <BarChart
                data={[...students].sort((a, b) => b.present - a.present)}
                margin={{ top: 10, right: 20, left: 0, bottom: 60 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} angle={-40} textAnchor="end" interval={0} />
                <YAxis stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} domain={[0, totalSessions]} />
                <Tooltip
                  contentStyle={{ backgroundColor: 'rgba(30,33,48,0.95)', border: 'none', borderRadius: '8px', color: '#fff' }}
                  formatter={(v, n, p) => [`${v} days (${((v/totalSessions)*100).toFixed(1)}%)`, 'Present']}
                />
                <Bar dataKey="present" name="Days Present" radius={[4,4,0,0]} barSize={16}>
                  {[...students].sort((a, b) => b.present - a.present).map((s, i) => (
                    <Cell key={i} fill={(s.present / totalSessions) * 100 >= 75 ? '#22c55e' : '#f87171'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Table */}
        <div className="card">
          <div className="card-header-row" style={{ padding: '16px 20px', fontWeight: 700, fontSize: '1rem', borderBottom: '1px solid var(--border-color)' }}>
            Class Attendance — Student List
          </div>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th onClick={() => requestSort('overview', 'present')} style={{ cursor: 'pointer' }}>
                    # {renderSortIcon('overview', 'present')}
                  </th>
                  <th onClick={() => requestSort('overview', 'name')} style={{ cursor: 'pointer' }}>
                    Name {renderSortIcon('overview', 'name')}
                    {renderFilterInput('overview', 'name', 'Search Name')}
                  </th>
                  <th onClick={() => requestSort('overview', 'rollNo')} style={{ cursor: 'pointer' }}>
                    Roll No {renderSortIcon('overview', 'rollNo')}
                    {renderFilterInput('overview', 'rollNo', 'Search ID')}
                  </th>
                  <th onClick={() => requestSort('overview', 'branch')} style={{ cursor: 'pointer' }}>
                    Branch {renderSortIcon('overview', 'branch')}
                    {renderFilterInput('overview', 'branch', 'Filter Branch')}
                  </th>
                  <th onClick={() => requestSort('overview', 'present')} style={{ cursor: 'pointer' }}>
                    Days Present / {totalSessions} {renderSortIcon('overview', 'present')}
                  </th>
                  <th onClick={() => requestSort('overview', 'present')} style={{ cursor: 'pointer' }}>
                    Attendance % {renderSortIcon('overview', 'present')}
                  </th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {getProcessedData(students, 'overview').map((s, idx) => {
                  const pct = ((s.present / totalSessions) * 100).toFixed(1);
                  const isGood = parseFloat(pct) >= 75;
                  return (
                    <tr key={idx}>
                      <td>{idx + 1}</td>
                      <td style={{ fontWeight: 600 }}>{s.name}</td>
                      <td style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>{s.rollNo}</td>
                      <td style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>{s.branch}</td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div style={{
                            height: 6, borderRadius: 3, background: 'var(--border-color)',
                            flex: 1, maxWidth: 80, overflow: 'hidden'
                          }}>
                            <div style={{
                              height: '100%', width: `${Math.min(100, (s.present / totalSessions) * 100)}%`,
                              background: isGood ? '#22c55e' : '#f87171', borderRadius: 3
                            }} />
                          </div>
                          <span style={{ fontWeight: 600 }}>{s.present}</span>
                        </div>
                      </td>
                      <td style={{ fontWeight: 700, color: isGood ? '#22c55e' : '#f87171' }}>{pct}%</td>
                      <td>
                        <span style={{
                          padding: '2px 10px', borderRadius: 20, fontSize: '0.75rem', fontWeight: 700,
                          background: isGood ? 'rgba(34,197,94,0.15)' : 'rgba(248,113,113,0.15)',
                          color: isGood ? '#22c55e' : '#f87171'
                        }}>
                          {isGood ? 'GOOD' : 'LOW'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  const renderMCQView = () => {
    if (!eliteMCQData) return <div className="loader-container" style={{ padding: '40px' }}><p>No MCQ data available for this batch.</p></div>;

    const allTestTitles = [...new Set(eliteMCQData.map(a => a.testTitle))];
    const testTitlesForFilter = ['All Tests', ...allTestTitles];
    
    const filteredData = mcqTestFilter === 'All Tests' 
      ? eliteMCQData 
      : eliteMCQData.filter(a => a.testTitle === mcqTestFilter);

    const totalAttempts = filteredData.length;
    const avgScore = totalAttempts > 0 
      ? (filteredData.reduce((acc, a) => acc + a.score, 0) / totalAttempts).toFixed(1)
      : 0;
    
    const studentPerformance = {};
    filteredData.forEach(a => {
      const id = a.rollNo.toUpperCase();
      if (!studentPerformance[id]) studentPerformance[id] = { name: a.name, rollNo: a.rollNo, totalPercent: 0, attempts: 0 };
      studentPerformance[id].totalPercent += a.percent;
      studentPerformance[id].attempts += 1;
    });
    
    const topStudents = Object.values(studentPerformance)
      .map(s => ({ ...s, avg: s.totalPercent / s.attempts }))
      .sort((a, b) => b.avg - a.avg)
      .slice(0, 10);

    const chartData = allTestTitles.map(title => {
      const attempts = eliteMCQData.filter(a => a.testTitle === title);
      const avg = attempts.reduce((acc, a) => acc + a.score, 0) / attempts.length;
      return { title: title.length > 20 ? title.substring(0, 17) + "..." : title, fullTitle: title, avg: parseFloat(avg.toFixed(1)), count: attempts.length };
    });

    return (
      <div className="mcq-view" style={{ animation: 'fadeIn 0.5s ease-out' }}>
        <div className="view-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
          <div>
            <h2 className="section-title">MCQ Performance Intelligence</h2>
            <p className="section-subtitle" style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Real-time results and multi-test analysis</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Filter by Test:</span>
            <select 
              className="filter-select"
              value={mcqTestFilter}
              onChange={(e) => setMcqTestFilter(e.target.value)}
              style={{ 
                padding: '10px 16px', 
                borderRadius: '10px', 
                background: '#1e293b', 
                color: '#fff', 
                border: '1px solid var(--border-color)',
                cursor: 'pointer',
                fontWeight: '500'
              }}
            >
              {testTitlesForFilter.map(t => <option key={t} value={t} style={{ background: '#1e293b', color: '#fff' }}>{t}</option>)}
            </select>
          </div>
        </div>

        <div className="metrics-grid" style={{ marginBottom: '24px' }}>
          <div className="metric-card">
            <div className="metric-header"><span>Total Submissions</span><Target size={18} /></div>
            <div className="metric-value" style={{ color: 'var(--accent)' }}>{totalAttempts}</div>
          </div>
          <div className="metric-card">
            <div className="metric-header"><span>Batch Avg (%)</span><Activity size={18} /></div>
            <div className="metric-value">{avgScore}%</div>
          </div>
          <div className="metric-card">
            <div className="metric-header"><span>Active Participants</span><Users size={18} /></div>
            <div className="metric-value">{Object.keys(studentPerformance).length}</div>
          </div>
          <div className="metric-card">
            <div className="metric-header"><span>Top Avg Score</span><TrendingUp size={18} /></div>
            <div className="metric-value" style={{ color: 'var(--success)' }}>
              {topStudents.length > 0 ? topStudents[0].avg.toFixed(1) : 0}%
            </div>
          </div>
        </div>

        {mcqTestFilter === 'All Tests' ? (
          <>
            <div className="cards-grid" style={{ 
              display: 'grid', 
              gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', 
              gap: '20px', 
              marginBottom: '32px' 
            }}>
              {chartData.map((test, idx) => (
                <div 
                  key={idx} 
                  className="card" 
                  onClick={() => setMcqTestFilter(test.fullTitle)}
                  style={{ 
                    cursor: 'pointer', 
                    padding: '24px', 
                    border: '1px solid rgba(255,255,255,0.05)',
                    transition: 'all 0.3s ease',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                    position: 'relative',
                    overflow: 'hidden'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'translateY(-5px)';
                    e.currentTarget.style.borderColor = 'var(--accent-blue)';
                    e.currentTarget.style.background = 'rgba(59,130,246,0.02)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'translateY(0)';
                    e.currentTarget.style.borderColor = 'rgba(255,255,255,0.05)';
                    e.currentTarget.style.background = 'transparent';
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div style={{ background: 'rgba(59,130,246,0.1)', padding: '8px', borderRadius: '8px' }}>
                      <FileText size={20} color="var(--accent-blue)" />
                    </div>
                    <div style={{ 
                      fontSize: '0.9rem', 
                      fontWeight: 700, 
                      color: test.avg >= 80 ? '#22c55e' : test.avg >= 50 ? '#3b82f6' : '#f43f5e' 
                    }}>
                      {test.avg}% Avg
                    </div>
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, lineHeight: 1.4 }}>{test.fullTitle}</h3>
                    <p style={{ margin: '4px 0 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                      Total Submissions: <span style={{ color: '#fff', fontWeight: 600 }}>{test.count}</span>
                    </p>
                  </div>
                  <div style={{ 
                    marginTop: 'auto', 
                    paddingTop: '12px', 
                    borderTop: '1px solid rgba(255,255,255,0.05)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: '0.8rem',
                    color: 'var(--text-muted)'
                  }}>
                    <span>View Analysis</span>
                    <TrendingUp size={14} />
                  </div>
                </div>
              ))}
            </div>

            <div className="card" style={{ marginBottom: '24px' }}>
              <div className="card-header-row" style={{ padding: '20px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h3 style={{ margin: 0 }}>Master Performance Scoreboard</h3>
                  <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Cumulative average across all MCQ tests</span>
                </div>
                <button 
                  onClick={() => exportToCSV(
                    getProcessedData(
                      studentDetails.map(s => {
                        const scores = Object.values(s.mcqScores || {}).map(v => v.percent);
                        const avg = scores.length > 0 ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : 0;
                        return { ...s, avg: parseFloat(avg), count: scores.length };
                      }),
                      'mcqMaster'
                    ).map((s, idx) => ({
                      Rank: idx + 1,
                      Name: s.name,
                      RollNo: s.rollNo || s.id,
                      Attempts: s.count,
                      Average_Performance: `${s.avg}%`
                    })),
                    'Master_MCQ_Scoreboard'
                  )}
                  style={{ 
                    padding: '8px 16px', 
                    borderRadius: '8px', 
                    background: 'var(--accent-blue)', 
                    border: 'none',
                    color: '#fff',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    fontWeight: '600',
                    fontSize: '0.9rem'
                  }}
                >
                  <Download size={16} /> Export CSV
                </button>
              </div>
              <div className="table-wrapper" style={{ maxHeight: '400px', overflowY: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th onClick={() => requestSort('mcqMaster', 'avg')} style={{ cursor: 'pointer' }}>
                        Rank {renderSortIcon('mcqMaster', 'avg')}
                      </th>
                      <th onClick={() => requestSort('mcqMaster', 'name')} style={{ cursor: 'pointer' }}>
                        Student Name {renderSortIcon('mcqMaster', 'name')}
                        {renderFilterInput('mcqMaster', 'name', 'Search Name')}
                      </th>
                      <th onClick={() => requestSort('mcqMaster', 'id')} style={{ cursor: 'pointer' }}>
                        Roll No {renderSortIcon('mcqMaster', 'id')}
                        {renderFilterInput('mcqMaster', 'id', 'Search ID')}
                      </th>
                      <th onClick={() => requestSort('mcqMaster', 'count')} style={{ cursor: 'pointer' }}>
                        Tests {renderSortIcon('mcqMaster', 'count')}
                      </th>
                      <th onClick={() => requestSort('mcqMaster', 'avg')} style={{ cursor: 'pointer', textAlign: 'right' }}>
                        Avg Performance {renderSortIcon('mcqMaster', 'avg')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {getProcessedData(
                      studentDetails.map(s => {
                        const scores = Object.values(s.mcqScores || {}).map(v => v.percent);
                        const avg = scores.length > 0 ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : 0;
                        return { ...s, avg: parseFloat(avg), count: scores.length };
                      }),
                      'mcqMaster'
                    ).map((s, idx) => (
                      <tr key={s.id} onClick={() => openStudentProfile(s)} style={{ cursor: 'pointer' }}>
                        <td style={{ color: idx < 3 ? '#fbbf24' : 'inherit', fontWeight: idx < 3 ? 'bold' : 'normal' }}>#{idx + 1}</td>
                        <td style={{ fontWeight: 600 }}>{s.name}</td>
                        <td style={{ fontSize: '0.85rem' }}>{s.rollNo || s.id}</td>
                        <td>{s.count} / {mcqResults.length}</td>
                        <td style={{ textAlign: 'right', fontWeight: 700, color: s.avg >= 80 ? '#22c55e' : s.avg >= 50 ? '#3b82f6' : '#f43f5e' }}>{s.avg}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        ) : (
          <div className="test-deep-dive" style={{ animation: 'fadeIn 0.3s ease' }}>
            <div style={{ marginBottom: '24px', display: 'flex', gap: '12px' }}>
              <button 
                onClick={() => setMcqTestFilter('All Tests')}
                style={{ 
                  padding: '8px 16px', 
                  borderRadius: '8px', 
                  background: 'rgba(255,255,255,0.05)', 
                  border: '1px solid var(--border-color)',
                  color: '#fff',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
              >
                <Zap size={16} /> Back to Catalog
              </button>
            </div>

            <div className="charts-grid" style={{ marginBottom: '24px' }}>
              <div className="chart-card">
                <h3 className="chart-header" style={{ marginBottom: '20px' }}>Score Distribution for Selected Test</h3>
                <div style={{ width: '100%', height: 350 }}>
                  <ResponsiveContainer>
                    <BarChart data={filteredData.slice(0, 50).sort((a,b) => b.score - a.score)}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                      <XAxis dataKey="name" stroke="#94a3b8" fontSize={9} tickLine={false} axisLine={false} angle={-45} textAnchor="end" height={80} interval={0} />
                      <YAxis stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} domain={[0, 100]} />
                      <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '12px' }} />
                      <Bar dataKey="percent" name="Score %" radius={[4,4,0,0]}>
                        {filteredData.slice(0, 50).sort((a,b) => b.score - a.score).map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.score >= 80 ? '#22c55e' : entry.score >= 50 ? '#3b82f6' : '#f43f5e'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="chart-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                  <h3 className="chart-header" style={{ margin: 0 }}>Top Performers in this Test</h3>
                  <button 
                    onClick={() => exportToCSV(
                      filteredData.slice().sort((a,b) => b.score - a.score).map((a, idx) => ({
                        Rank: idx + 1,
                        Name: a.name,
                        RollNo: a.rollNo,
                        Score_Percent: `${a.percent.toFixed(1)}%`
                      })),
                      `MCQ_Report_${mcqTestFilter.replace(/\s+/g, '_')}`
                    )}
                    style={{ 
                      padding: '6px 12px', 
                      fontSize: '0.8rem', 
                      borderRadius: '6px', 
                      background: 'rgba(59,130,246,0.1)', 
                      border: '1px solid rgba(59,130,246,0.2)',
                      color: 'var(--accent-blue)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <Download size={14} /> Export Report
                  </button>
                </div>
                <div className="table-wrapper" style={{ maxHeight: '350px', overflowY: 'auto' }}>
                  <table className="data-table" style={{ fontSize: '0.85rem' }}>
                    <thead>
                      <tr>
                        <th onClick={() => requestSort('mcqDeep', 'score')} style={{ cursor: 'pointer' }}>
                          # {renderSortIcon('mcqDeep', 'score')}
                        </th>
                        <th onClick={() => requestSort('mcqDeep', 'name')} style={{ cursor: 'pointer' }}>
                          Student {renderSortIcon('mcqDeep', 'name')}
                          {renderFilterInput('mcqDeep', 'name', 'Search Name')}
                        </th>
                        <th onClick={() => requestSort('mcqDeep', 'score')} style={{ cursor: 'pointer', textAlign: 'right' }}>
                          Score % {renderSortIcon('mcqDeep', 'score')}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {getProcessedData(
                        filteredData.map(a => ({ ...a })),
                        'mcqDeep'
                      ).slice(0, 20).map((a, idx) => (
                        <tr key={idx} onClick={() => {
                          const studentObj = studentDetails.find(sd => sd.id === a.rollNo.toUpperCase());
                          if (studentObj) openStudentProfile(studentObj);
                        }} style={{ cursor: 'pointer' }}>
                          <td style={{ color: 'var(--text-muted)' }}>{idx + 1}</td>
                          <td style={{ fontWeight: 600 }}>
                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                              <span>{a.name}</span>
                              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{a.rollNo}</span>
                            </div>
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: 700, color: a.percent >= 80 ? '#22c55e' : a.percent >= 50 ? '#3b82f6' : '#f43f5e' }}>
                            {a.percent.toFixed(1)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="card">
          <div className="card-header-row" style={{ padding: '20px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0 }}>Detailed Submission Logs</h3>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Showing {totalAttempts} attempts</span>
          </div>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th onClick={() => requestSort('mcqLogs', 'timestamp')} style={{ cursor: 'pointer' }}>
                    Timestamp {renderSortIcon('mcqLogs', 'timestamp')}
                  </th>
                  <th onClick={() => requestSort('mcqLogs', 'name')} style={{ cursor: 'pointer' }}>
                    Student Name {renderSortIcon('mcqLogs', 'name')}
                    {renderFilterInput('mcqLogs', 'name', 'Search Name')}
                  </th>
                  <th onClick={() => requestSort('mcqLogs', 'rollNo')} style={{ cursor: 'pointer' }}>
                    Roll No {renderSortIcon('mcqLogs', 'rollNo')}
                    {renderFilterInput('mcqLogs', 'rollNo', 'Search ID')}
                  </th>
                  <th onClick={() => requestSort('mcqLogs', 'testTitle')} style={{ cursor: 'pointer' }}>
                    Test Title {renderSortIcon('mcqLogs', 'testTitle')}
                    {renderFilterInput('mcqLogs', 'testTitle', 'Search Test')}
                  </th>
                  <th onClick={() => requestSort('mcqLogs', 'score')} style={{ cursor: 'pointer' }}>
                    Score (%) {renderSortIcon('mcqLogs', 'score')}
                  </th>
                  <th onClick={() => requestSort('mcqLogs', 'duration')} style={{ cursor: 'pointer' }}>
                    Duration {renderSortIcon('mcqLogs', 'duration')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {getProcessedData(filteredData, 'mcqLogs').map((a, idx) => (
                  <tr key={idx} style={{ transition: 'background 0.2s' }}>
                    <td style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {new Date(a.timestamp).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                    </td>
                    <td style={{ fontWeight: 600 }}>{a.name}</td>
                    <td style={{ fontSize: '0.85rem', letterSpacing: '0.5px' }}>{a.rollNo}</td>
                    <td style={{ color: '#94a3b8', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={a.testTitle}>
                      {a.testTitle}
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ 
                          fontWeight: 700, 
                          color: a.percent >= 80 ? '#22c55e' : a.percent >= 50 ? '#3b82f6' : '#f43f5e',
                          minWidth: '45px'
                        }}>
                          {a.score} / {a.totalQuestions}
                        </span>
                        <div style={{ width: '40px', height: '4px', borderRadius: '2px', background: 'rgba(255,255,255,0.05)', overflow: 'hidden' }}>
                          <div style={{ 
                            width: `${a.percent}%`, 
                            height: '100%', 
                            background: a.percent >= 80 ? '#22c55e' : a.percent >= 50 ? '#3b82f6' : '#f43f5e' 
                          }} />
                        </div>
                      </div>
                    </td>
                    <td style={{ fontSize: '0.85rem' }}>{a.duration}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className={`app-container ${isSidebarOpen ? 'sidebar-open' : ''}`}>
      <div className="mobile-overlay" onClick={() => setIsSidebarOpen(false)}></div>
      <aside className={`sidebar ${isSidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
          <div className="logo-section" style={{ marginBottom: 0 }}>
            <div className="logo-icon"><Zap size={22} color="#fbbf24" fill="#fbbf24" /></div>
            <span className="logo-text" style={{ fontSize: '1.5rem', letterSpacing: '2px', fontWeight: '800' }}>iPortal</span>
          </div>
          <button className="mobile-close-sidebar" onClick={() => setIsSidebarOpen(false)}>
            <X size={24} />
          </button>
        </div>
        <nav className="nav-menu">
          <div className="nav-divider">BATCH SELECTION</div>
          <div className={`nav-item ${activeBatch === 2027 ? 'active' : ''}`} onClick={() => { setActiveBatch(2027); setIsSidebarOpen(false); }}>
            <Target size={18} /><span>2027 Batch</span>
          </div>
          <div className={`nav-item ${activeBatch === '2027-ELITE' ? 'active' : ''}`} onClick={() => { setActiveBatch('2027-ELITE'); setIsSidebarOpen(false); }}>
            <Award size={18} /><span>2027-ELITE</span>
          </div>
          <div className={`nav-item ${activeBatch === 2028 ? 'active' : ''}`} onClick={() => { setActiveBatch(2028); setIsSidebarOpen(false); }}>
            <Target size={18} /><span>2028 Batch</span>
          </div>

          <div className="nav-divider" style={{ marginTop: '24px' }}>QUICK RESOURCES</div>
          <a href={dashboardLinks.daily} target="_blank" rel="noreferrer" className="nav-link-item">
            <ExternalLink size={16} /> <span>Daily Coding (2k27 & 2k28)</span>
          </a>

          {(activeBatch === 2027 || activeBatch === '2027-ELITE') && (
            <>
              <a href={dashboardLinks.weekly2k27} target="_blank" rel="noreferrer" className="nav-link-item">
                <ExternalLink size={16} /> <span>2k27 Weekly Assessment</span>
              </a>
              <a href={dashboardLinks.attendanceElite2k27} target="_blank" rel="noreferrer" className="nav-link-item">
                <ExternalLink size={16} /> <span>2k27 Elite Attendance</span>
              </a>
              <a href={dashboardLinks.postCollege2k27} target="_blank" rel="noreferrer" className="nav-link-item">
                <ExternalLink size={16} /> <span>2k27 Training Activities</span>
              </a>
            </>
          )}

          {activeBatch === 2028 && (
            <>
              <a href={dashboardLinks.weekly2k28} target="_blank" rel="noreferrer" className="nav-link-item">
                <ExternalLink size={16} /> <span>2k28 Weekly Assessment</span>
              </a>
              <a href={dashboardLinks.class2k28} target="_blank" rel="noreferrer" className="nav-link-item">
                <ExternalLink size={16} /> <span>2k28 Class Assessment</span>
              </a>
              <a href={dashboardLinks.attendance2k28} target="_blank" rel="noreferrer" className="nav-link-item">
                <ExternalLink size={16} /> <span>2k28 Attendance</span>
              </a>
            </>
          )}

          <div className="nav-divider" style={{ marginTop: '16px', opacity: 0.6 }}>OTHER LINKS</div>
          <a href={dashboardLinks.attendance2k26} target="_blank" rel="noreferrer" className="nav-link-item">
            <ExternalLink size={16} /> <span>2k26 Attendance (General)</span>
          </a>
          <a href={dashboardLinks.syllabus} className="nav-link-item" style={{ opacity: 0.5 }}>
            <ExternalLink size={16} /> <span>Syllabus (2k27 & 2k28)</span>
          </a>
          <a href={dashboardLinks.tracker} className="nav-link-item" style={{ opacity: 0.5 }}>
            <ExternalLink size={16} /> <span>Syllabus Tracker</span>
          </a>
        </nav>
      </aside>

      <main className="main-content">
        <header className="header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button className="mobile-menu-btn" onClick={() => setIsSidebarOpen(true)}>
              <Menu size={24} />
            </button>
            <div>
              <h1 className="page-title">{activeBatch} Assessment Intelligence</h1>
              <p className="page-subtitle">Interactive performance & attendance overview</p>
            </div>
          </div>
          <div className="header-actions">
            <div className="search-bar">
              <Search size={18} className="search-icon" />
              <input 
                type="text" 
                placeholder="Search Student..." 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && <X size={16} className="clear-search" onClick={() => setSearchQuery('')} />}
            </div>
            <button className="export-main-btn" onClick={() => setShowDownloadCenter(true)}>
              <Download size={18} /> Export Center
            </button>
          </div>
        </header>

        <div className="view-tabs">
          {tabs.map(tab => (
            <button
              key={tab.id}
              className={`tab-btn ${activeView === tab.id ? 'active' : ''}`}
              onClick={() => setActiveView(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div ref={reportRef} className="report-container">
          {activeView === 'overview' && renderOverview()}
          {activeView === 'weekly' && renderWeeklyView()}
          {activeView === 'daily' && renderDailyView()}
          {activeView === 'class' && renderClassView()}
          {activeView === 'attendance' && renderAttendanceView()}
          {activeView === 'mcq' && renderMCQView()}
        </div>
      </main>

      {showProfile && selectedStudent && (
        <div className="modal-overlay">
          <div className="profile-modal">
            <div ref={studentReportRef} className="report-container" style={{ padding: '0' }}>
              <div className="profile-header">
                <div className="student-identifier">
                  <div className="profile-avatar"><Award size={24} /></div>
                  <div>
                    <h2 className="profile-name">{selectedStudent.name}</h2>
                    <p className="profile-id">ID: {selectedStudent.id} | Batch: {activeBatch}</p>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '12px' }}>
                  <button className="export-btn" onClick={handleExportStudentPDF}>
                    <Download size={16} /> Download
                  </button>
                  <button className="close-modal" onClick={() => setShowProfile(false)}><X size={24} /></button>
                </div>
              </div>
              
              <div className="profile-content">
                <div className="profile-summary">
                  <div className="p-stat">
                    <span className="p-label">Aggregated Score</span>
                    <span className="p-value">{selectedStudent.totalScore}</span>
                  </div>
                  <div className="p-stat">
                    <span className="p-label">Weekly Attendance</span>
                    <span className="p-value">{selectedStudent.weeklyTaken} / {weeklyAssessments.length}</span>
                  </div>
                  <div className="p-stat">
                    <span className="p-label">Daily Coding Attempts</span>
                    <span className="p-value">{selectedStudent.dailyTaken}</span>
                  </div>
                </div>

                <div className="profile-charts">
                  <div className="p-chart-card">
                     <h3>Weekly Score Trend</h3>
                     <div style={{ height: 200 }}>
                       <ResponsiveContainer>
                         <BarChart data={weeklyAssessments.map(w => ({ 
                             label: w.label, 
                             score: selectedStudent.weeklyScores[w.label] || 0 
                           }))}>
                           <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                           <XAxis dataKey="label" stroke="#64748b" fontSize={10} />
                           <YAxis stroke="#64748b" fontSize={10} />
                           <Tooltip contentStyle={{ background: '#1e293b', border: 'none' }} />
                           <Bar dataKey="score" fill="#3b82f6" radius={[4, 4, 0, 0]}>
                              {weeklyAssessments.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={selectedStudent.weeklyScores[entry.label] > 0 ? '#3b82f6' : 'rgba(255,255,255,0.1)'} />
                              ))}
                           </Bar>
                         </BarChart>
                       </ResponsiveContainer>
                     </div>
                  </div>
                </div>

                <div className="profile-details-grid">
                  <div className="p-details-box">
                    <h4>Daily Coding Highlights</h4>
                    <div className="p-list">
                      {selectedStudent.dailyScores.slice(-5).map((s, i) => (
                        <div key={i} className="p-list-item">
                          <span>{s.date}</span>
                          <span>{s.mark} pts</span>
                        </div>
                      ))}
                      {selectedStudent.dailyScores.length === 0 && <p>No daily attempts recorded.</p>}
                    </div>
                  </div>
                  {selectedStudent.classScores && (
                    <div className="p-details-box">
                      <h4>Class Assessment History</h4>
                      <div className="p-list">
                        {Object.entries(selectedStudent.classScores).map(([date, mark]) => (
                          <div key={date} className="p-list-item">
                            <span>{date}</span>
                            <span>{mark} pts</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {selectedStudent.mcqScores && selectedStudent.mcqScores.length > 0 && (
                    <div className="p-details-box" style={{ gridColumn: 'span 2' }}>
                      <h4>MCQ Attempt History</h4>
                      <div className="table-wrapper" style={{ maxHeight: '300px', overflowY: 'auto' }}>
                        <table className="data-table" style={{ fontSize: '0.85rem' }}>
                          <thead>
                            <tr>
                              <th onClick={() => requestSort('mcqDeep', 'timestamp')} style={{ cursor: 'pointer' }}>
                                Date {renderSortIcon('mcqDeep', 'timestamp')}
                              </th>
                              <th onClick={() => requestSort('mcqDeep', 'testTitle')} style={{ cursor: 'pointer' }}>
                                Test Title {renderSortIcon('mcqDeep', 'testTitle')}
                                {renderFilterInput('mcqDeep', 'testTitle', 'Search Test')}
                              </th>
                              <th onClick={() => requestSort('mcqDeep', 'score')} style={{ cursor: 'pointer', textAlign: 'right' }}>
                                Score {renderSortIcon('mcqDeep', 'score')}
                              </th>
                              <th onClick={() => requestSort('mcqDeep', 'percent')} style={{ cursor: 'pointer', textAlign: 'right' }}>
                                % {renderSortIcon('mcqDeep', 'percent')}
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {getProcessedData(selectedStudent.mcqScores || [], 'mcqDeep').map((a, i) => (
                              <tr key={i}>
                                <td style={{ color: 'var(--text-muted)' }}>{new Date(a.timestamp).toLocaleDateString()}</td>
                                <td style={{ fontWeight: 600 }}>{a.testTitle}</td>
                                <td style={{ textAlign: 'right', fontWeight: 600 }}>{a.score} / {a.totalQuestions}</td>
                                <td style={{ textAlign: 'right', fontWeight: 700, color: a.percent >= 80 ? '#22c55e' : a.percent >= 50 ? '#3b82f6' : '#f43f5e' }}>
                                  {a.percent.toFixed(1)}%
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {showDownloadCenter && (
        <div className="modal-overlay">
          <div className="profile-modal" style={{ maxWidth: '600px' }}>
            <div className="profile-header">
              <h2 className="profile-name">Export Center — {activeBatch} Batch</h2>
              <button className="close-modal" onClick={() => setShowDownloadCenter(false)}><X size={24} /></button>
            </div>
            <div className="profile-content">
              <p style={{ color: 'var(--text-muted)', marginBottom: '24px' }}>
                Select a report type to download. Data is strictly limited to the currently active {activeBatch} batch.
              </p>
              
              <div className="download-options">
                <div className="download-card" onClick={handleExportCSV}>
                  <div className="download-icon"><FileText size={24} /></div>
                  <div className="download-info">
                    <h3>Complete Performance Matrix</h3>
                    <p>Full student database with individual scores for all tests (CSV format)</p>
                  </div>
                </div>

                <div className="download-card" onClick={() => handleExportPDF(reportRef, `${activeView}_Summary`)}>
                  <div className="download-icon"><BarChart3 size={24} /></div>
                  <div className="download-info">
                    <h3>Current View Dashboard</h3>
                    <p>Visual report of the active {activeView} tab with charts (PDF format)</p>
                  </div>
                </div>

                {selectedStudent ? (
                  <div className="download-card" onClick={handleExportStudentPDF}>
                    <div className="download-icon"><Users size={24} /></div>
                    <div className="download-info">
                      <h3>Report for {selectedStudent.name}</h3>
                      <p>Detailed individual performance profile (PDF format)</p>
                    </div>
                  </div>
                ) : (
                  <div className="download-card disabled">
                    <div className="download-icon" style={{ opacity: 0.5 }}><Users size={24} /></div>
                    <div className="download-info" style={{ opacity: 0.5 }}>
                      <h3>Individual Student Report</h3>
                      <p>Search and select a student to enable this report</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
