// Popup script with director selection integration

const DOM = {
    classSelect: document.getElementById('classSelect'),
    directorSelect: document.getElementById('directorSelect'),
    studentInfo: document.getElementById('studentInfo'),
    collectBtn: document.getElementById('collectBtn'),
    collectAllBtn: document.getElementById('collectAllBtn'),
    status: document.getElementById('status'),
    statusContent: document.getElementById('statusContent'),
    progressFill: document.getElementById('progressFill'),
    dataInfo: document.getElementById('dataInfo'),
    quartersCount: document.getElementById('quartersCount'),
    subjectsCount: document.getElementById('subjectsCount'),
    exportSection: document.getElementById('exportSection'),
    exportPdfBtn: document.getElementById('exportPdfBtn'),
    clearDataBtn: document.getElementById('clearDataBtn'),
    previewSection: document.getElementById('previewSection'),
    togglePreview: document.getElementById('togglePreview'),
    previewContent: document.getElementById('previewContent')
};

// Initialize
document.addEventListener('DOMContentLoaded', init);

async function init() {
    console.log('Popup initialized');
    
    // Load saved preferences
    const saved = await StorageManager.getGradesData();
    if (saved && saved.selectedClass) {
        DOM.classSelect.value = saved.selectedClass;
    }
    if (saved && saved.selectedDirector) {
        DOM.directorSelect.value = saved.selectedDirector;
    }

    // Get student info
    updateStudentInfo();
    updateDataDisplay();

    // Event handlers
    DOM.classSelect.addEventListener('change', handleClassChange);
    DOM.directorSelect.addEventListener('change', handleDirectorChange);
    DOM.collectBtn.addEventListener('click', handleCollectCurrent);
    DOM.collectAllBtn.addEventListener('click', handleCollectAll);
    DOM.exportPdfBtn.addEventListener('click', handleExportPdf);
    DOM.clearDataBtn.addEventListener('click', handleClearData);
    DOM.togglePreview.addEventListener('click', handleTogglePreview);
}

async function handleClassChange(e) {
    const selectedClass = e.target.value;
    if (selectedClass) {
        const data = await StorageManager.getGradesData();
        data.selectedClass = selectedClass;
        await StorageManager.saveGradesData(data);
        console.log('Class changed to:', selectedClass);
    }
}

async function handleDirectorChange(e) {
    const selectedDirector = e.target.value;
    if (selectedDirector) {
        const data = await StorageManager.getGradesData();
        data.selectedDirector = selectedDirector;
        await StorageManager.saveGradesData(data);
        console.log('Director changed to:', selectedDirector);
    }
}

async function updateStudentInfo() {
    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        
        chrome.tabs.sendMessage(tab.id, { type: 'GET_STUDENT_INFO' }, (response) => {
            if (response && response.data) {
                DOM.studentInfo.innerHTML = `
                    <div>
                        <strong>${response.data.name}</strong><br>
                        <small style="color: #999;">${response.data.timestamp}</small>
                    </div>
                `;
            }
        });
    } catch (error) {
        console.error('Error updating student info:', error);
    }
}

async function handleCollectCurrent() {
    const selectedClass = DOM.classSelect.value;
    
    if (!selectedClass) {
        showStatus('⚠️ Please select a grade');
        return;
    }

    showStatus('Collecting grades...');
    DOM.collectBtn.disabled = true;
    updateProgress(30);

    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        
        chrome.tabs.sendMessage(tab.id, { type: 'GET_CURRENT_GRADES' }, async (response) => {
            if (response && response.success) {
                updateProgress(60);
                
                // Get page info
                chrome.tabs.sendMessage(tab.id, { type: 'GET_PAGE_INFO' }, async (pageInfo) => {
                    const data = await StorageManager.getGradesData();
                    const pageData = pageInfo.data || {};
                    
                    // Add grades with quarter info
                    if (!data.quarters) data.quarters = {};
                    
                    const quarter = pageData.quarter || 1;
                    data.quarters[`quarter_${quarter}`] = {
                        quarterNumber: quarter,
                        grades: response.data,
                        collected: new Date().toLocaleString('en-US'),
                        pageClass: pageData.class
                    };
                    
                    data.selectedClass = selectedClass;
                    
                    updateProgress(90);
                    await StorageManager.saveGradesData(data);
                    updateProgress(100);
                    
                    updateDataDisplay();
                    showStatus(`✅ Quarter ${quarter} grades collected!`);
                    
                    setTimeout(() => {
                        DOM.collectBtn.disabled = false;
                        hideStatus();
                    }, 2000);
                });
            }
        });
    } catch (error) {
        console.error('Error collecting grades:', error);
        showStatus('❌ Error collecting grades');
        DOM.collectBtn.disabled = false;
        setTimeout(hideStatus, 3000);
    }
}

async function handleCollectAll() {
    const selectedClass = DOM.classSelect.value;
    
    if (!selectedClass) {
        showStatus('⚠️ Please select a grade');
        return;
    }

    showStatus('Collecting grades from all quarters...');
    DOM.collectAllBtn.disabled = true;
    
    const quarters = [1, 2, 3, 4];
    let collected = 0;

    for (const quarter of quarters) {
        updateProgress((collected / quarters.length) * 100);
        
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            
            await new Promise((resolve) => {
                chrome.tabs.sendMessage(tab.id, { type: 'GET_CURRENT_GRADES' }, async (response) => {
                    if (response && response.success) {
                        const data = await StorageManager.getGradesData();
                        
                        if (!data.quarters) data.quarters = {};
                        
                        data.quarters[`quarter_${quarter}`] = {
                            quarterNumber: quarter,
                            grades: response.data,
                            collected: new Date().toLocaleString('en-US')
                        };
                        
                        data.selectedClass = selectedClass;
                        await StorageManager.saveGradesData(data);
                        
                        collected++;
                        updateProgress((collected / quarters.length) * 100);
                        showStatus(`Collected: ${collected}/${quarters.length} quarters`);
                    }
                    resolve();
                });
            });

            // Small delay between requests
            await new Promise(resolve => setTimeout(resolve, 500));
        } catch (error) {
            console.error(`Error collecting quarter ${quarter}:`, error);
        }
    }

    updateProgress(100);
    updateDataDisplay();
    showStatus('✅ All quarters collected!');
    
    setTimeout(() => {
        DOM.collectAllBtn.disabled = false;
        hideStatus();
    }, 2000);
}

async function handleExportPdf() {
    const selectedClass = DOM.classSelect.value;
    const selectedDirector = DOM.directorSelect.value;
    
    if (!selectedClass) {
        showStatus('⚠️ Please select a grade');
        return;
    }

    if (!selectedDirector) {
        showStatus('⚠️ Please select a principal');
        return;
    }

    showStatus('Creating PDF...');
    DOM.exportPdfBtn.disabled = true;
    updateProgress(50);

    try {
        const data = await StorageManager.getGradesData();
        
        if (!data.quarters || Object.keys(data.quarters).length === 0) {
            showStatus('⚠️ No grades collected');
            DOM.exportPdfBtn.disabled = false;
            setTimeout(hideStatus, 3000);
            return;
        }

        updateProgress(75);
        await PdfExporter.generateAndDownloadPdf(data, selectedClass, selectedDirector);
        updateProgress(100);
        
        showStatus('✅ PDF downloaded!');
        setTimeout(() => {
            DOM.exportPdfBtn.disabled = false;
            hideStatus();
        }, 2000);
    } catch (error) {
        console.error('Error exporting PDF:', error);
        showStatus('❌ Error creating PDF');
        DOM.exportPdfBtn.disabled = false;
        setTimeout(hideStatus, 3000);
    }
}

async function handleClearData() {
    if (confirm('Are you sure? All collected grades will be deleted.')) {
        await StorageManager.clearGradesData();
        updateDataDisplay();
        showStatus('✅ Data cleared');
        setTimeout(hideStatus, 2000);
    }
}

function handleTogglePreview() {
    DOM.previewContent.style.display = 
        DOM.previewContent.style.display === 'none' ? 'block' : 'none';
    DOM.togglePreview.textContent = 
        DOM.previewContent.style.display === 'none' ? '▶' : '▼';
}

async function updateDataDisplay() {
    const data = await StorageManager.getGradesData();
    
    if (!data.quarters || Object.keys(data.quarters).length === 0) {
        DOM.dataInfo.classList.add('hidden');
        DOM.exportSection.classList.add('hidden');
        DOM.previewSection.classList.add('hidden');
        return;
    }

    const quarters = Object.values(data.quarters);
    const allGrades = quarters.flatMap(q => q.grades);
    const uniqueSubjects = new Set(allGrades.map(g => g.subject));

    DOM.quartersCount.textContent = quarters.length;
    DOM.subjectsCount.textContent = uniqueSubjects.size;

    DOM.dataInfo.classList.remove('hidden');
    DOM.exportSection.classList.remove('hidden');
    DOM.previewSection.classList.remove('hidden');

    // Generate preview
    generatePreview(data);
}

function generatePreview(data) {
    let html = '<table class="preview-table"><thead><tr><th>Subject</th>';
    
    const quarters = Object.values(data.quarters).sort((a, b) => a.quarterNumber - b.quarterNumber);
    
    quarters.forEach(q => {
        html += `<th>Q${q.quarterNumber}</th>`;
    });
    
    html += '<th>Average</th></tr></thead><tbody>';

    const subjectMap = new Map();
    
    // Collect all subjects
    quarters.forEach(quarter => {
        quarter.grades.forEach(grade => {
            if (!subjectMap.has(grade.subject)) {
                subjectMap.set(grade.subject, {});
            }
            subjectMap.get(grade.subject)[`q${quarter.quarterNumber}`] = grade.grade;
        });
    });

    // Generate table rows
    subjectMap.forEach((marks, subject) => {
        html += `<tr><td style="font-weight: 500;">${subject}</td>`;
        
        let gradesArray = [];
        quarters.forEach(q => {
            const mark = marks[`q${q.quarterNumber}`];
            html += `<td style="text-align: center; ${getGradeColor(mark)}">${mark || '-'}</td>`;
            if (mark && mark !== 'Test') gradesArray.push(mark);
        });
        
        const average = gradesArray.length > 0 
            ? (gradesArray.reduce((a, b) => a + b, 0) / gradesArray.length).toFixed(1)
            : '-';
        
        html += `<td style="font-weight: 500; text-align: center;">${average}</td></tr>`;
    });

    html += '</tbody></table>';
    DOM.previewContent.innerHTML = html;
}

function getGradeColor(grade) {
    if (!grade || grade === 'Test') return '';
    
    switch(grade) {
        case 5:
            return 'background-color: #d4edda; color: #155724;';
        case 4:
            return 'background-color: #d1ecf1; color: #0c5460;';
        case 3:
            return 'background-color: #fff3cd; color: #856404;';
        default:
            return 'background-color: #f8d7da; color: #721c24;';
    }
}

function showStatus(message) {
    DOM.statusContent.textContent = message;
    DOM.status.classList.remove('hidden');
}

function hideStatus() {
    DOM.status.classList.add('hidden');
}

function updateProgress(percent) {
    DOM.progressFill.style.width = percent + '%';
}

// ============ Storage Manager ============

const StorageManager = {
    async getGradesData() {
        return new Promise((resolve) => {
            chrome.storage.local.get('gradesData', (result) => {
                resolve(result.gradesData || {
                    quarters: {},
                    selectedClass: null,
                    selectedDirector: 'sikhimbekov_r',
                    lastUpdated: null
                });
            });
        });
    },

    async saveGradesData(data) {
        return new Promise((resolve) => {
            data.lastUpdated = new Date().toISOString();
            chrome.storage.local.set({ gradesData: data }, resolve);
        });
    },

    async clearGradesData() {
        return new Promise((resolve) => {
            chrome.storage.local.remove('gradesData', resolve);
        });
    }
};

// ============ Director Manager ============

const DirectorManager = {
    async getDirectorInfo(directorId) {
        const directors = {
            'kuralbayev_k': {
                id: 'kuralbayev_k',
                fullName: 'Kuralbayev K.',
                position: 'Principal',
                signatureImage: 'iVBORw0KGgoAAAANSUhEUgAAAJYAAAAoCAYAAAA7bVD4AAAABHNCSVQICAgIfAhkiAAAAAlwSFlzAAAOxAAADsQBlSsOGwAAABl0RVh0U29mdHdhcmUAd3d3Lmlua3NjYXBlLm9yZ5vuPBoAAANqSURBVHic7doxiBtBDAbgz10SbxFSwUYKL1ixEBsrO1gkGKuFHawEsZIUlmARKwuRymAh2ESBhQhYCbaJS6gkWIiPwtRc5XEzO3Mzuzv7M/A1NzPf7jM7T28VRVEURVEURf/P1dXVJZvNZoXD4fDvdrt9Wq/XF5PJRH6/X9LpdL4UCgWZzWbyer2STCaFz+eTQCAgmUxG7Ha70+l8MhwORa/Xi9/vl4uLCxkOh/L29iZ/f39ydXUlaGRlMhnxer2STCal1+tJuVwWsVisSJIkgUBACoWCGI1GeXt7k/f3d1mv1+p5W61WpVKpyMbGhvR6PZnP57K5uSmZTEbS6bRYrVYZDocyGo3kxcVFZTIZSafTEo1GxWAwCJJkQXJzc1NlMhkpFArS7XZlMBjIdDoVtVotta5Vv9+X/X5fdrudbG5uyvPzs5jNZkgSBcnd3Z00m00plUrSarWkXq9XltZqNSpXr9eRJEnq9TqVXlpaSq1Wk2q1+qVVr9elaZqkUinRNE0qlYoMBoNKqdVqUqVSoZJEURQFkuTi4oL6/X4pFApU6uPjQzweD5UqFApUkiTp9XpU8vP5pTQQCEip9OPjQzweD5VyOp1UMhKJ8BOEXbTb7VQmFApRSUj+Y7PZQA4HMBgMVPL1+UWl/lJpPB6nmXC//X4vl5eXVMrtdlPJn/q9kZOTE6qYzWaoPBgM+AlCLlqtFhUEJKm0Xq+pJDw+6UVKPjtK5WU5HY5+vy+XlpfRPqmUHxAQAPH7/VTyIUmqJJSnUhDdw7hv9EXk1M+6aDSa+Plnw+TkJJU8OjqikmDiBWwLEX6nkeFwSB0DBQKR8cIWBkpBPKcfx4iSJEmhUIhqVkiBH8e/DYPBQGq1GpVqtVpUMhQKUclut/unSv1+n0rBdDxeKdF1HZVSKBQqf9+i0Sg1YEGn03GwLAFut1tFORxOCgXRPWQmZrMZ37MLuGg2m1Qq5nI5/gKxqzaa5jkLYG/9MYCnSSRJKm8O0MnFxQV/gdiVNpsNqtkyGAwY3XGO7qF1RJf+m0Lhw9YRMlj3aVsAGOyXQRAEQRAEQRAEQRAEQRAEQRAEQRAEQRAEQRAEQRAEQRAE/VvwBb4xVMaKTrL0AAAAAElFTkSuQmCC'
            },
            'sikhimbekov_r': {
                id: 'sikhimbekov_r',
                fullName: 'Sikhimbekov R.',
                position: 'Principal',
                signatureImage: 'iVBORw0KGgoAAAANSUhEUgAAAJYAAAAoCAYAAAA7bVD4AAAABHNCSVQICAgIfAhkiAAAAAlwSFlzAAAOxAAADsQBlSsOGwAAABl0RVh0U29mdHdhcmUAd3d3Lmlua3NjYXBlLm9yZ5vuPBoAAANqSURBVHic7doxiBtBDAbgz10SbxFSwUYKL1ixEBsrO1gkGKuFHawEsZIUlmARKwuRymAh2ESBhQhYCbaJS6gkWIiPwtRc5XEzO3Mzuzv7M/A1NzPf7jM7T28VRVEURVEURf/P1dXVJZvNZoXD4fDvdrt9Wq/XF5PJRH6/X9LpdL4UCgWZzWbyer2STCaFz+eTQCAgmUxG7Ha70+l8MhwORa/Xi9/vl4uLCxkOh/L29iZ/f39ydXUlaGRlMhnxer2STCal1+tJuVwWsVisSJIkgUBACoWCGI1GeXt7k/f3d1mv1+p5W61WpVKpyMbGhvR6PZnP57K5uSmZTEbS6bRYrVYZDocyGo3kxcVFZTIZSafTEo1GxWAwCJJkQXJzc1NlMhkpFArS7XZlMBjIdDoVtVotta5Vv9+X/X5fdrudbG5uyvPzs5jNZkgSBcnd3Z80m80plUrSarWkXq9XltZqNSpXr9eRJEnq9TqVXlpaSq1Wk2q1+qVVr9elaZqkUinRNE0qlYoMBoNKqdVqUqVSoZJEURQFkuTi4oL6/X4pFApU6uPjQzweD5UqFApUkiTp9XpU8vP5pTQQCEip9OPjQzweD5VyOp1UMhKJ8BOEXbTb7VQmFApRSUj+Y7PZQA4HMBgMVPL1+UWl/lJpPB6nmXC//X4vl5eXVMrtdlPJn/q9kZOTE6qYzWaoPBgM+AlCLlqtFhUEJKm0Xq+pJDw+6UVKPjtK5WU5HY5+vy+XlpfRPqmUHxAQAPH7/VTyIUmqJJSnUhDdw7hv9EXk1M+6aDSa+Plnw+TkJJU8OjqikmDiBWwLEX6nkeFwSB0DBQKR8cIWBkpBPKcfx4iSJEmhUIhqVkiBH8e/DYPBQGq1GpVqtVpUMhQKUclut/unSv1+n0rBdDxeKdF1HZVSKBQqf9+i0Sg1YEGn03GwLAFut1tFORxOCgXRPWQmZrMZ37MLuGg2m1Qq5nI5/gKxqzaa5jkLYG/9MYCnSSRJKm8O0MnFxQV/gdiVNpsNqtkyGAwY3XGO7qF1RJf+m0Lhw9YRMlj3aVsAGOyXQRAEQRAEQRAEQRAEQRAEQRAEQRAEQRAEQRAEQRAEQRAE/VvwBb4xVMaKTrL0AAAAAElFTkSuQmCC'
            }
        };
        return directors[directorId] || directors['sikhimbekov_r'];
    }
};
