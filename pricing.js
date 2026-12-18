const modal = document.getElementById('inventory-modal');
const modalTitle = document.getElementById('inventory-modal-title');
const modalStatus = document.getElementById('inventory-modal-status');
const searchInput = document.getElementById('inventory-search');
const modalTable = document.getElementById('inventory-modal-table');
const modalTableHead = modalTable.tHead;
const modalTableBody = modalTable.tBodies[0];

let lastFocusedElement = null;
let activeRequest = 0;
let currentHeaders = [];
let currentRows = [];

function setModalStatus(message, isError = false) {
    modalStatus.textContent = message;
    modalStatus.classList.toggle('error', isError);
    modalStatus.hidden = !message;
}

function decodeCsv(buffer) {
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(buffer).replace(/^\uFEFF/, '');
    } catch {
        return new TextDecoder('gb18030').decode(buffer).replace(/^\uFEFF/, '');
    }
}

function parseCsv(text) {
    const rows = [];
    let row = [];
    let field = '';
    let quoted = false;

    for (let index = 0; index < text.length; index += 1) {
        const character = text[index];
        if (character === '"') {
            if (quoted && text[index + 1] === '"') {
                field += '"';
                index += 1;
            } else {
                quoted = !quoted;
            }
        } else if (character === ',' && !quoted) {
            row.push(field);
            field = '';
        } else if ((character === '\n' || character === '\r') && !quoted) {
            if (character === '\r' && text[index + 1] === '\n') index += 1;
            row.push(field);
            rows.push(row);
            row = [];
            field = '';
        } else {
            field += character;
        }
    }

    if (field || row.length) {
        row.push(field);
        rows.push(row);
    }

    const parsedRows = rows
        .map(cells => cells.map(cell => cell.trim()))
        .filter(cells => cells.some(cell => cell));
    if (!parsedRows.length) return { headers: [], rows: [] };

    const columnCount = Math.max(...parsedRows.map(cells => cells.length));
    const headers = Array.from({ length: columnCount }, (_, index) =>
        parsedRows[0][index] || `列${index + 1}`
    );
    const inventoryRows = parsedRows.slice(1).map(cells =>
        Array.from({ length: columnCount }, (_, index) => cells[index] || '')
    );
    return { headers, rows: inventoryRows };
}

function renderModalTable(headers, rows) {
    const query = searchInput.value.trim().toLocaleLowerCase();
    const visibleRows = rows.filter(row =>
        (row[0] || '').toLocaleLowerCase().includes(query)
    );

    modalTableHead.replaceChildren();
    modalTableBody.replaceChildren();

    const headerRow = document.createElement('tr');
    headers.forEach(header => {
        const cell = document.createElement('th');
        cell.scope = 'col';
        cell.textContent = header;
        headerRow.appendChild(cell);
    });
    modalTableHead.appendChild(headerRow);

    const fragment = document.createDocumentFragment();
    visibleRows.forEach(row => {
        const tableRow = document.createElement('tr');
        row.forEach(value => {
            const cell = document.createElement('td');
            cell.textContent = value;
            tableRow.appendChild(cell);
        });
        fragment.appendChild(tableRow);
    });
    modalTableBody.appendChild(fragment);

    if (query) {
        setModalStatus(visibleRows.length
            ? `找到 ${visibleRows.length} / ${rows.length} 件道具。`
            : '没有找到匹配的道具。'
        );
    } else {
        setModalStatus(`共 ${rows.length} 件道具。`);
    }
}

function openModal() {
    lastFocusedElement = document.activeElement;
    modal.hidden = false;
    document.body.classList.add('modal-open');
    modal.querySelector('.inventory-modal-close').focus();
}

function closeModal() {
    modal.hidden = true;
    document.body.classList.remove('modal-open');
    activeRequest += 1;
    if (lastFocusedElement) lastFocusedElement.focus();
}

async function showInventory(game, csvFile) {
    const requestId = ++activeRequest;
    modalTitle.textContent = `${game}库存`;
    currentHeaders = [];
    currentRows = [];
    searchInput.value = '';
    searchInput.disabled = true;
    modalTableHead.replaceChildren();
    modalTableBody.replaceChildren();
    setModalStatus('正在加载库存...');
    openModal();

    try {
        const response = await fetch(`./${encodeURIComponent(csvFile)}`, { cache: 'no-store' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        if (requestId !== activeRequest) return;

        const { headers, rows } = parseCsv(decodeCsv(await response.arrayBuffer()));
        if (requestId !== activeRequest) return;

        currentHeaders = headers;
        currentRows = rows;
        searchInput.disabled = !rows.length;

        if (!rows.length) {
            renderModalTable(headers, []);
            setModalStatus('暂无库存。');
            return;
        }

        renderModalTable(headers, rows);
    } catch {
        if (requestId !== activeRequest) return;
        setModalStatus('库存加载失败，请稍后重试。', true);
    }
}

searchInput.addEventListener('input', () => {
    renderModalTable(currentHeaders, currentRows);
});

document.addEventListener('click', event => {
    const openButton = event.target.closest('.inventory-open');
    if (openButton) {
        showInventory(openButton.dataset.game, openButton.dataset.csv);
        return;
    }
    if (event.target.closest('[data-close]')) closeModal();
});

document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !modal.hidden) closeModal();
});
