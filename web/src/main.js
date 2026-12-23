import '../public/style.css';
import JSZip from 'jszip';

const STORAGE_KEY = 'gotier-web-state';
let state = createInitialState();
let draggedItem = null;
let selectedFiles = [];
const imageSources = new Map();

const titleEl = document.getElementById('tierlist-title');
const boardEl = document.getElementById('board');
const poolEl = document.getElementById('pool');
const inputTitleEl = document.getElementById('input-item-title');
const itemImageInput = document.getElementById('item-image-input');
const openTierInput = document.getElementById('open-tier-input');
const selectedImageLabel = document.getElementById('selected-image-label');
const editModal = document.getElementById('edit-tier-modal');
const editRankInput = document.getElementById('edit-tier-rank');
const editColorInput = document.getElementById('edit-tier-color');
const modalTitle = editModal.querySelector('h3');
const btnDeleteTier = document.getElementById('btn-delete-tier');
let editingOldRank = null;
let isCreatingTier = false;

function createInitialState() {
  return {
    title: 'Goti - Go TierMaker',
    tiers: [
      { rank: 'S', color: '#FF7F7F', members: [] },
      { rank: 'A', color: '#FFBF7F', members: [] },
      { rank: 'B', color: '#FFDF7F', members: [] },
      { rank: 'C', color: '#FFFF7F', members: [] },
      { rank: 'D', color: '#BFFF7F', members: [] },
    ],
    pool: [],
  };
}

function persistState() {
  const persisted = { state, images: Object.fromEntries(imageSources.entries()) };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
}

function restoreState() {
  try {
    const persisted = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!persisted?.state) return;
    state = persisted.state;
    for (const [name, source] of Object.entries(persisted.images || {})) {
      imageSources.set(name, source);
    }
  } catch (error) {
    console.error('Erro ao restaurar estado local:', error);
  }
}

function render() {
  titleEl.textContent = state.title || 'Goti - Go TierMaker';
  boardEl.innerHTML = '';
  poolEl.innerHTML = '';

  state.tiers.forEach((tier, tierIndex) => {
    const row = document.createElement('div');
    row.className = 'tier-row';

    const label = document.createElement('div');
    label.className = 'tier-label';
    label.style.backgroundColor = tier.color || '#ccc';
    label.textContent = tier.rank;
    label.title = 'Clique para editar nome e cor';
    label.addEventListener('click', () => openEditTierModal(tier));

    const members = document.createElement('div');
    members.className = 'tier-members';
    members.dataset.rank = tier.rank;

    members.addEventListener('dragover', (event) => {
      if (!draggedItem || event.dataTransfer?.types?.includes('Files')) return;
      event.preventDefault();
      members.classList.add('drag-over');
    });
    members.addEventListener('dragleave', () => members.classList.remove('drag-over'));
    members.addEventListener('drop', (event) => {
      if (event.dataTransfer?.types?.includes('Files')) return;
      event.preventDefault();
      members.classList.remove('drag-over');
      if (!draggedItem) return;

      const cards = Array.from(members.querySelectorAll('.item-card'));
      const targetCard = event.target.closest('.item-card');
      let newIndex = cards.length;
      if (targetCard) {
        const rect = targetCard.getBoundingClientRect();
        const cardIndex = cards.indexOf(targetCard);
        newIndex = event.clientX > rect.left + rect.width / 2 ? cardIndex + 1 : cardIndex;
      }
      moveItem(draggedItem, tier.rank, newIndex);
    });

    tier.members.forEach((item) => members.appendChild(createCard(item)));

    const controls = document.createElement('div');
    controls.className = 'tier-controls';

    const btnUp = document.createElement('button');
    btnUp.type = 'button';
    btnUp.textContent = '↑';
    btnUp.title = 'Mover tier para cima';
    btnUp.disabled = tierIndex === 0;
    btnUp.addEventListener('click', () => {
      if (tierIndex === 0) return;
      swapTiers(tier.rank, state.tiers[tierIndex - 1].rank);
    });

    const btnDown = document.createElement('button');
    btnDown.type = 'button';
    btnDown.textContent = '↓';
    btnDown.title = 'Mover tier para baixo';
    btnDown.disabled = tierIndex === state.tiers.length - 1;
    btnDown.addEventListener('click', () => {
      if (tierIndex === state.tiers.length - 1) return;
      swapTiers(tier.rank, state.tiers[tierIndex + 1].rank);
    });

    controls.append(btnUp, btnDown);
    row.append(label, members, controls);
    boardEl.appendChild(row);
  });

  state.pool.forEach((item) => poolEl.appendChild(createCard(item)));
  persistState();
}

function createCard(item) {
  const card = document.createElement('div');
  card.className = 'item-card';
  card.draggable = true;
  card.title = item.title;

  if (item.image) {
    const img = document.createElement('img');
    img.src = imageSources.get(item.image) || item.image;
    img.alt = item.title;
    card.appendChild(img);
  } else {
    const span = document.createElement('span');
    span.className = 'item-card-text';
    span.textContent = item.title;
    card.appendChild(span);
  }

  card.addEventListener('dragstart', (event) => {
    draggedItem = item;
    event.dataTransfer.effectAllowed = 'move';
  });
  card.addEventListener('dragend', () => { draggedItem = null; });
  return card;
}

function findItemLocation(itemId) {
  const poolIndex = state.pool.findIndex((item) => item.id === itemId);
  if (poolIndex !== -1) return { kind: 'pool', index: poolIndex };
  for (const tier of state.tiers) {
    const index = tier.members.findIndex((item) => item.id === itemId);
    if (index !== -1) return { kind: 'tier', rank: tier.rank, index };
  }
  return null;
}

function removeItemEverywhere(itemId) {
  const location = findItemLocation(itemId);
  if (!location) return null;
  if (location.kind === 'pool') {
    state.pool.splice(location.index, 1);
  } else {
    const tier = state.tiers.find((candidate) => candidate.rank === location.rank);
    tier.members.splice(location.index, 1);
  }
  return location;
}

function moveItem(item, targetRank, requestedIndex) {
  const oldLocation = removeItemEverywhere(item.id);
  const tier = state.tiers.find((candidate) => candidate.rank === targetRank);
  if (!tier) return;

  let index = requestedIndex;
  if (oldLocation?.kind === 'tier' && oldLocation.rank === targetRank && oldLocation.index < index) {
    index -= 1;
  }
  index = Math.max(0, Math.min(index, tier.members.length));
  tier.members.splice(index, 0, item);
  render();
}

function moveItemToPool(item) {
  removeItemEverywhere(item.id);
  state.pool.push(item);
  render();
}

function swapTiers(rankA, rankB) {
  const indexA = state.tiers.findIndex((tier) => tier.rank === rankA);
  const indexB = state.tiers.findIndex((tier) => tier.rank === rankB);
  if (indexA === -1 || indexB === -1) return;
  [state.tiers[indexA], state.tiers[indexB]] = [state.tiers[indexB], state.tiers[indexA]];
  render();
}

function formatTitleFromFile(filename) {
  return filename
    .replace(/\.[^/.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function importImageFiles(fileList, customTitle = '') {
  const files = Array.from(fileList).filter((file) => file.type.startsWith('image/'));
  if (files.length === 0) return;

  for (const file of files) {
    const dataURL = await readFileAsDataURL(file);
    const title = files.length === 1 && customTitle.trim()
      ? customTitle.trim()
      : formatTitleFromFile(file.name);
    const safeName = file.name.replace(/[^\w.-]+/g, '_');
    const imageName = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${safeName}`;
    imageSources.set(imageName, dataURL);
    state.pool.push({
      id: crypto.randomUUID?.() || `${Date.now()}_${Math.random()}`,
      title,
      image: imageName,
    });
  }
  render();
}

document.getElementById('btn-open').addEventListener('click', () => openTierInput.click());
openTierInput.addEventListener('change', async () => {
  const file = openTierInput.files[0];
  if (!file) return;
  try {
    await openTierFile(file);
  } catch (error) {
    console.error(error);
    alert('Erro ao abrir arquivo .tier: ' + error.message);
  } finally {
    openTierInput.value = '';
  }
});

async function openTierFile(file) {
  const zip = await JSZip.loadAsync(file);
  const manifest = zip.file('dados.json');
  if (!manifest) throw new Error('Arquivo .tier invalido: dados.json nao encontrado');

  const loaded = JSON.parse(await manifest.async('text'));
  if (!Array.isArray(loaded.tiers) || !Array.isArray(loaded.pool)) {
    throw new Error('Estrutura de TierList invalida');
  }

  imageSources.clear();
  for (const [name, entry] of Object.entries(zip.files)) {
    if (name.startsWith('images/') && !entry.dir) {
      const blob = await entry.async('blob');
      imageSources.set(name.slice('images/'.length), await blobToDataURL(blob));
    }
  }
  state = loaded;
  render();
}

function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function dataURLToBlob(dataURL) {
  const [header, base64] = dataURL.split(',', 2);
  const mime = header.match(/:(.*?);/)?.[1] || 'application/octet-stream';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

document.getElementById('btn-save').addEventListener('click', async () => {
  try {
    state.title = titleEl.textContent.trim() || 'Goti - Go TierMaker';
    render();

    const zip = new JSZip();
    zip.file('dados.json', JSON.stringify(state, null, 2));
    const imageNames = new Set();
    for (const tier of state.tiers) tier.members.forEach((item) => item.image && imageNames.add(item.image));
    state.pool.forEach((item) => item.image && imageNames.add(item.image));
    for (const imageName of imageNames) {
      const source = imageSources.get(imageName);
      if (source?.startsWith('data:')) zip.file(`images/${imageName}`, dataURLToBlob(source));
    }

    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    const filename = (state.title || 'minha_lista')
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
      .trim() || 'minha_lista';
    anchor.href = url;
    anchor.download = `${filename}.tier`;
    anchor.click();
    URL.revokeObjectURL(url);
  } catch (error) {
    console.error(error);
    alert('Erro ao salvar arquivo .tier: ' + error.message);
  }
});

document.getElementById('btn-pick-image').addEventListener('click', () => itemImageInput.click());
itemImageInput.addEventListener('change', () => {
  selectedFiles = Array.from(itemImageInput.files).filter((file) => file.type.startsWith('image/'));
  if (selectedFiles.length === 0) {
    selectedImageLabel.textContent = 'Sem foto';
    inputTitleEl.placeholder = 'Nome do jogo, filme ou obra...';
  } else if (selectedFiles.length === 1) {
    selectedImageLabel.textContent = selectedFiles[0].name;
    if (!inputTitleEl.value.trim()) {
      inputTitleEl.value = formatTitleFromFile(selectedFiles[0].name);
      inputTitleEl.select();
    }
  } else {
    selectedImageLabel.textContent = `${selectedFiles.length} fotos selecionadas`;
    inputTitleEl.value = '';
    inputTitleEl.placeholder = `${selectedFiles.length} imagens selecionadas (usará o nome de cada arquivo)`;
  }
});

['dragenter', 'dragover', 'dragleave', 'drop'].forEach((eventName) => {
  window.addEventListener(eventName, (event) => {
    if (event.dataTransfer?.types?.includes('Files')) event.preventDefault();
  });
});

poolEl.addEventListener('dragover', (event) => {
  if (event.dataTransfer?.types?.includes('Files')) {
    event.preventDefault();
    poolEl.classList.add('drag-over-files');
  } else if (draggedItem) {
    event.preventDefault();
  }
});
poolEl.addEventListener('dragleave', () => poolEl.classList.remove('drag-over-files'));
poolEl.addEventListener('drop', async (event) => {
  poolEl.classList.remove('drag-over-files');
  if (event.dataTransfer?.files?.length > 0) {
    event.preventDefault();
    await importImageFiles(event.dataTransfer.files);
  } else if (draggedItem) {
    event.preventDefault();
    moveItemToPool(draggedItem);
  }
});

document.getElementById('btn-add-item').addEventListener('click', async () => {
  const title = inputTitleEl.value.trim();
  try {
    if (selectedFiles.length > 0) {
      await importImageFiles(selectedFiles, title);
    } else {
      if (!title) return;
      state.pool.push({
        id: crypto.randomUUID?.() || `${Date.now()}_${Math.random()}`,
        title,
        image: '',
      });
      render();
    }
    selectedFiles = [];
    itemImageInput.value = '';
    inputTitleEl.value = '';
    inputTitleEl.placeholder = 'Nome do jogo, filme ou obra...';
    selectedImageLabel.textContent = 'Sem foto';
  } catch (error) {
    console.error('Erro ao adicionar item:', error);
  }
});

inputTitleEl.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') document.getElementById('btn-add-item').click();
});

document.getElementById('btn-add-tier').addEventListener('click', openCreateTierModal);

document.getElementById('btn-save-edit-tier').addEventListener('click', () => {
  const rankName = editRankInput.value.trim();
  const color = editColorInput.value;
  if (!rankName) return;

  if (isCreatingTier) {
    if (state.tiers.some((tier) => tier.rank === rankName)) {
      alert(`Já existe uma tier com o nome "${rankName}".`);
      return;
    }
    state.tiers.push({ rank: rankName, color, members: [] });
  } else if (editingOldRank) {
    if (state.tiers.some((tier) => tier.rank === rankName && tier.rank !== editingOldRank)) {
      alert(`Já existe uma tier com o nome "${rankName}".`);
      return;
    }
    const tier = state.tiers.find((candidate) => candidate.rank === editingOldRank);
    tier.rank = rankName;
    tier.color = color;
  }
  closeEditTierModal();
  render();
});

function openCreateTierModal() {
  isCreatingTier = true;
  editingOldRank = null;
  modalTitle.textContent = 'Nova Tier';
  editRankInput.value = '';
  editColorInput.value = '#a78bfa';
  btnDeleteTier.style.display = 'none';
  editModal.classList.remove('hidden');
  editRankInput.focus();
}

function openEditTierModal(tier) {
  isCreatingTier = false;
  editingOldRank = tier.rank;
  modalTitle.textContent = 'Editar Tier';
  editRankInput.value = tier.rank;
  editColorInput.value = tier.color?.startsWith('#') ? tier.color : '#cccccc';
  btnDeleteTier.style.display = 'inline-block';
  editModal.classList.remove('hidden');
  editRankInput.focus();
}

function closeEditTierModal() {
  editingOldRank = null;
  editModal.classList.add('hidden');
}

document.getElementById('btn-cancel-edit-tier').addEventListener('click', closeEditTierModal);
editModal.addEventListener('click', (event) => {
  if (event.target === editModal) closeEditTierModal();
});

document.getElementById('btn-delete-tier').addEventListener('click', () => {
  if (!editingOldRank) return;
  if (!confirm(`Excluir a tier "${editingOldRank}"? Os itens voltarão para o Pool.`)) return;
  const index = state.tiers.findIndex((tier) => tier.rank === editingOldRank);
  if (index !== -1) {
    state.pool.push(...state.tiers[index].members);
    state.tiers.splice(index, 1);
  }
  closeEditTierModal();
  render();
});

titleEl.addEventListener('blur', () => {
  state.title = titleEl.textContent.trim() || 'Goti - Go TierMaker';
  titleEl.textContent = state.title;
  render();
});
titleEl.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    titleEl.blur();
  }
});

restoreState();
render();
