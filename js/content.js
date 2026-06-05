// Subject translation map from Kazakh to English
const SUBJECT_TRANSLATIONS = {
    'Поведение': 'Behavior',
    'Казак тілі': 'Kazakh Language',
    'Казак Әдебиеті': 'Kazakh Literature',
    'Орыс тілі мен әдебиеті': 'Russian Language and Literature',
    'Ағылшын Тілі': 'English Language',
    'Алгебра және анализ бастамалары': 'Algebra and Analysis Basics',
    'Геометрия': 'Geometry',
    'Информатика': 'Computer Science',
    'Физика': 'Physics',
    'География': 'Geography',
    'Дүниежүзі Тарихы': 'World History',
    'Қазақстан Тарихы': 'Kazakhstan History',
    'Дене Шынықтыру': 'Physical Education',
    'Апғашқы ескері және технологиялық дайындық': 'Technology and Design',
    'Түрік тілі': 'Turkish Language',
    'Жаһандық құзіреттіліх': 'Global Competencies',
    'Өнер': 'Arts',
    'Музыка': 'Music',
    'Химия': 'Chemistry',
    'Биология': 'Biology',
    'Әлеуметтану': 'Social Studies',
    'Құқық': 'Law',
    'Экономика': 'Economics',
    'Психология': 'Psychology',
    'Философия': 'Philosophy',
    'Әлеуметтік ғылымдар': 'Social Sciences',
    'Ұлттық әдебиет': 'National Literature',
    'Сәулет және дизайн': 'Architecture and Design',
};

console.log('Edupage Grades Collector - Content script loaded');

// Слушаем сообщения от popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('Message received:', request.type);

    if (request.type === 'GET_CURRENT_GRADES') {
        const grades = parseCurrentGrades();
        sendResponse({ success: true, data: grades });
    } else if (request.type === 'GET_STUDENT_INFO') {
        const studentInfo = getStudentInfo();
        sendResponse({ success: true, data: studentInfo });
    } else if (request.type === 'GET_PAGE_INFO') {
        const pageInfo = getPageInfo();
        sendResponse({ success: true, data: pageInfo });
    }
});

/**
 * Парсит оценки с текущей страницы
 */
function parseCurrentGrades() {
    const grades = [];
    
    try {
        // Получаем все строки таблицы с предметами
        const rows = document.querySelectorAll('table tbody tr');
        
        rows.forEach(row => {
            const cells = row.querySelectorAll('td');
            if (cells.length < 2) return;

            const subjectName = cells[0]?.textContent?.trim();
            if (!subjectName) return;

            // Получаем оценку из колонки "классификация"
            const classificationCell = cells[1]?.textContent?.trim();
            const gradeMark = extractGrade(classificationCell);

            // Получаем итоговую годовую оценку
            const finalCell = cells[cells.length - 1]?.textContent?.trim();
            const finalGrade = extractGrade(finalCell);

            // Переводим название предмета на английский
            const englishSubjectName = translateSubject(subjectName);

            grades.push({
                subject: englishSubjectName,
                subjectKazakh: subjectName,
                grade: gradeMark,
                finalGrade: finalGrade,
                isEmpty: !gradeMark
            });
        });

        console.log('Parsed grades:', grades);
        return grades;
    } catch (error) {
        console.error('Error parsing grades:', error);
        return [];
    }
}

/**
 * Переводит название предмета на английский
 */
function translateSubject(kazakhSubject) {
    const trimmed = kazakhSubject.trim();
    return SUBJECT_TRANSLATIONS[trimmed] || trimmed;
}

/**
 * Извлекает оценку из текста (1-5 или "есеп")
 */
function extractGrade(text) {
    if (!text) return null;
    
    const trimmed = text.trim();
    
    // Проверяем на "есеп" (тест/контрольная)
    if (trimmed.toLowerCase() === 'есеп') {
        return 'Test';
    }
    
    // Ищем цифру 1-5
    const match = trimmed.match(/[1-5]/);
    return match ? parseInt(match[0]) : null;
}

/**
 * Получает информацию о студенте
 */
function getStudentInfo() {
    try {
        // Ищем имя студента в шапке страницы
        const nameElements = document.querySelectorAll('.font_36, .font_32, h1, .student-name, [class*="name"]');
        
        let studentName = 'Unknown Student';
        for (const elem of nameElements) {
            const text = elem.textContent.trim();
            if (text.length > 2 && text.length < 100) {
                studentName = text;
                break;
            }
        }

        return {
            name: studentName,
            timestamp: new Date().toLocaleString('en-US')
        };
    } catch (error) {
        console.error('Error getting student info:', error);
        return {
            name: 'Unknown Student',
            timestamp: new Date().toLocaleString('en-US')
        };
    }
}

/**
 * Получает информацию о текущей странице (класс, четверть)
 */
function getPageInfo() {
    try {
        const pageText = document.body.innerText;
        
        // Ищем информацию о четверти (четверть 1/4, четверть 2/4 и т.д.)
        const quarterMatch = pageText.match(/четверть\s+(\d)\/4/i);
        const quarter = quarterMatch ? parseInt(quarterMatch[1]) : null;
        
        // Ищем информацию о классе (7 класс, 8 класс и т.д.)
        const classMatch = pageText.match(/(\d+)\s+класс/i);
        const classNumber = classMatch ? parseInt(classMatch[1]) : null;

        // Альтернативный способ поиска семестра через HTML
        const semesterText = document.body.innerText;
        const classificationMatch = semesterText.match(/классификация\s*-\s*четверть\s+(\d)\/4/);
        const alternativeQuarter = classificationMatch ? parseInt(classificationMatch[1]) : null;

        return {
            quarter: quarter || alternativeQuarter,
            class: classNumber,
            url: window.location.href,
            timestamp: new Date().toISOString()
        };
    } catch (error) {
        console.error('Error getting page info:', error);
        return {
            quarter: null,
            class: null,
            url: window.location.href,
            timestamp: new Date().toISOString()
        };
    }
}

/**
 * Добавляет визуальный индикатор сбора данных
 */
function showCollectionIndicator() {
    const indicator = document.createElement('div');
    indicator.id = 'grades-collection-indicator';
    indicator.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        color: white;
        padding: 12px 16px;
        border-radius: 6px;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
        z-index: 10000;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        font-size: 13px;
        font-weight: 500;
        animation: slideIn 0.3s ease-out;
    `;
    
    indicator.innerHTML = '✓ Grades collected!';
    document.body.appendChild(indicator);
    
    setTimeout(() => {
        indicator.style.animation = 'slideOut 0.3s ease-out';
        setTimeout(() => indicator.remove(), 300);
    }, 2000);
}

// Сообщаем background script, что content script готов
chrome.runtime.sendMessage({ type: 'CONTENT_SCRIPT_READY' }).catch(() => {
    // Ошибка при отправке игнорируется
});
