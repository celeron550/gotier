import '../public/style.css'
import * as TierListService from '../bindings/goti/gotier-app/tierlistservice.js';

let draggedItem = null;
let selectedFiles = [];

// Elementos da tela
const titleEl = document.getElementById('tierlist-title');
const boardEl = document.getElementById('board');
const poolEl = document.getElementById('pool');
const inputTitleEl = document.getElementById('input-item-title');
const itemImageInput = document.getElementById('item-image-input');
const selectedImageLabel = document.getElementById('selected-image-label');
const editModal = document.getElementById('edit-tier-modal');
const editRankInput = document.getElementById('edit-tier-rank');
const editColorInput = document.getElementById('edit-tier-color');

const modalTitle = editModal.querySelector('h3');
const btnDeleteTier = document.getElementById('btn-delete-tier');
let editingOldRank = null;
let isCreatingTier = false;

// Carrega o estado inicial do backend em Go
async function loadState() {
  try {
    const state = await TierListService.GetState();
    render(state);
  } catch (err) {
    console.error('Erro ao carregar estado:', err);
  }
}

// Renderiza o quadro inteiro a partir da struct TierList do Go
function render(state) {
  if (!state) return;

  titleEl.textContent = state.title || 'Goti - Go TierMaker';
  boardEl.innerHTML = '';
  poolEl.innerHTML = '';

  // 1. Desenha cada Tier (S, A, B, C, D...)
  (state.tiers || []).forEach((tier, i) => {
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

    // Eventos de Drag-and-Drop na linha da Tier (cards)
    members.addEventListener('dragover', (e) => {
      if (e.dataTransfer?.types?.includes('Files')) return;
      if (!draggedItem) return;
      e.preventDefault();
      members.classList.add('drag-over');
    });

    members.addEventListener('dragleave', () => {
      members.classList.remove('drag-over');
    });

    members.addEventListener('drop', async (e) => {
      if (e.dataTransfer?.types?.includes('Files')) return;
      e.preventDefault();
      members.classList.remove('drag-over');
      if (!draggedItem) return;

      // Se soltou em cima de um card, usa a posição dele; senão, vai para o fim
      const targetCard = e.target.closest('.item-card');
      const cards = Array.from(members.querySelectorAll('.item-card'));
      let newIndex = cards.length;

      if (targetCard) {
        const rect = targetCard.getBoundingClientRect();
        const isAfter = e.clientX > rect.left + rect.width / 2;
        const cardIdx = cards.indexOf(targetCard);
        newIndex = isAfter ? cardIdx + 1 : cardIdx;
      }

      // Se já estava no mesmo rank e antes do destino, ajusta o índice
      const oldIdx = (tier.members || []).findIndex((m) => m.id === draggedItem.id);
      if (oldIdx !== -1 && oldIdx < newIndex) {
        newIndex -= 1;
      }

      try {
        const updated = await TierListService.MoveItem(draggedItem, tier.rank, newIndex);
        render(updated);
      } catch (err) {
        console.error('Erro ao mover item:', err);
      } finally {
        draggedItem = null;
      }
    });

    // Adiciona os cards dentro da Tier
    (tier.members || []).forEach((item) => {
      members.appendChild(createCard(item));
    });

    // Botões de subir/descer a Tier
    const controls = document.createElement('div');
    controls.className = 'tier-controls';

    const btnUp = document.createElement('button');
    btnUp.type = 'button';
    btnUp.textContent = '↑';
    btnUp.title = 'Mover tier para cima';
    btnUp.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (i === 0) return;
      const updated = await TierListService.SwapTiers(tier.rank, state.tiers[i - 1].rank);
      render(updated);
    });

    const btnDown = document.createElement('button');
    btnDown.type = 'button';
    btnDown.textContent = '↓';
    btnDown.title = 'Mover tier para baixo';
    btnDown.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (i === state.tiers.length - 1) return;
      const updated = await TierListService.SwapTiers(tier.rank, state.tiers[i + 1].rank);
      render(updated);
    });

    controls.appendChild(btnUp);
    controls.appendChild(btnDown);

    row.appendChild(label);
    row.appendChild(members);
    row.appendChild(controls);
    boardEl.appendChild(row);
  });

  // 2. Desenha os itens que estão no Pool
  (state.pool || []).forEach((item) => {
    poolEl.appendChild(createCard(item));
  });
}

// Cria o quadradinho arrastável para cada mídia
function createCard(item) {
  const card = document.createElement('div');
  card.className = 'item-card';
  card.draggable = true;
  card.title = item.title;

  if (item.image) {
    const img = document.createElement('img');
    img.src = `/images/${item.image}`;
    img.alt = item.title;
    card.appendChild(img);
  } else {
    const span = document.createElement('span');
    span.className = 'item-card-text';
    span.textContent = item.title;
    card.appendChild(span);
  }

  card.addEventListener('dragstart', () => {
    draggedItem = item;
  });

  card.addEventListener('dragend', () => {
    draggedItem = null;
  });

  return card;
}

// --- Abrir e Salvar arquivo .tier ---

document.getElementById('btn-open').addEventListener('click', async () => {
  try {
    const updated = await TierListService.OpenFile();
    if (updated) {
      render(updated);
    }
  } catch (err) {
    console.error('Erro ao abrir .tier:', err);
    alert('Erro ao abrir arquivo .tier: ' + err);
  }
});

document.getElementById('btn-save').addEventListener('click', async () => {
  try {
    const currentTitle = titleEl.textContent.trim() || 'Goti - Go TierMaker';
    await TierListService.SetTitle(currentTitle);
    await TierListService.SaveFile();
  } catch (err) {
    console.error('Erro ao salvar .tier:', err);
    alert('Erro ao salvar arquivo .tier: ' + err);
  }
});

// --- Utilitários para Imagens ---

function formatTitleFromFile(filename) {
  return filename
    .replace(/\.[^/.]+$/, '') // remove a extensão (.png, .jpg, etc.)
    .replace(/[_-]+/g, ' ')   // troca _ e - por espaço
    .replace(/\s+/g, ' ')     // remove espaços duplos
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

async function importImageFiles(fileList, customTitleForSingle = '') {
  const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
  if (files.length === 0) return;

  let updated;
  for (const file of files) {
    const dataURL = await readFileAsDataURL(file);
    const title =
      files.length === 1 && customTitleForSingle.trim()
        ? customTitleForSingle.trim()
        : formatTitleFromFile(file.name);

    updated = await TierListService.AddItemFromBase64(title, file.name, dataURL);
  }

  if (updated) {
    render(updated);
  }
}

// --- Seleção de Fotos (1 ou várias) ---

document.getElementById('btn-pick-image').addEventListener('click', () => {
  itemImageInput.click();
});

itemImageInput.addEventListener('change', () => {
  selectedFiles = Array.from(itemImageInput.files).filter((f) =>
    f.type.startsWith('image/')
  );

  if (selectedFiles.length === 0) {
    selectedImageLabel.textContent = 'Sem foto';
    inputTitleEl.placeholder = 'Nome do jogo, filme ou obra...';
    return;
  }

  if (selectedFiles.length === 1) {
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

// --- Drag and Drop de Arquivos no Pool ---

// Evita que a janela abra a imagem se soltar fora da área
['dragenter', 'dragover', 'dragleave', 'drop'].forEach((evt) => {
  window.addEventListener(evt, (e) => {
    if (e.dataTransfer?.types?.includes('Files')) {
      e.preventDefault();
    }
  });
});

poolEl.addEventListener('dragover', (e) => {
  if (e.dataTransfer?.types?.includes('Files')) {
    e.preventDefault();
    poolEl.classList.add('drag-over-files');
  }
});

poolEl.addEventListener('dragleave', () => {
  poolEl.classList.remove('drag-over-files');
});

poolEl.addEventListener('drop', async (e) => {
  poolEl.classList.remove('drag-over-files');
  if (e.dataTransfer?.files?.length > 0) {
    e.preventDefault();
    await importImageFiles(e.dataTransfer.files);
  }
});

// --- Ações dos Botões ---

document.getElementById('btn-add-item').addEventListener('click', async () => {
  const title = inputTitleEl.value.trim();

  try {
    if (selectedFiles.length > 0) {
      await importImageFiles(selectedFiles, title);
    } else {
      if (!title) return;
      const id = String(Date.now());
      const updated = await TierListService.AddItem(id, title, '');
      render(updated);
    }

    // Limpa o formulário para o próximo item
    selectedFiles = [];
    itemImageInput.value = '';
    inputTitleEl.value = '';
    inputTitleEl.placeholder = 'Nome do jogo, filme ou obra...';
    selectedImageLabel.textContent = 'Sem foto';
  } catch (err) {
    console.error('Erro ao adicionar item:', err);
  }
});

// Permitir adicionar pressionando Enter
inputTitleEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    document.getElementById('btn-add-item').click();
  }
});

// --- Modal de Criar / Editar / Excluir Tier ---

document.getElementById('btn-add-tier').addEventListener('click', openCreateTierModal);

document.getElementById('btn-save-edit-tier').addEventListener('click', async () => {
  const rankName = editRankInput.value.trim();
  const color = editColorInput.value;
  if (!rankName) return;

  try {
    let updated;
    if (isCreatingTier) {
      updated = await TierListService.AddTier(rankName, color);
    } else if (editingOldRank) {
      updated = await TierListService.UpdateTier(editingOldRank, rankName, color);
    }
    closeEditTierModal();
    render(updated);
  } catch (err) {
    alert('Erro ao salvar Tier: ' + err);
  }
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
  editColorInput.value = tier.color && tier.color.startsWith('#') ? tier.color : '#cccccc';
  btnDeleteTier.style.display = 'inline-block';
  editModal.classList.remove('hidden');
  editRankInput.focus();
}

function closeEditTierModal() {
  editingOldRank = null;
  editModal.classList.add('hidden');
}

document.getElementById('btn-cancel-edit-tier').addEventListener('click', closeEditTierModal);

// Fecha o modal ao clicar fora da caixa
editModal.addEventListener('click', (e) => {
  if (e.target === editModal) closeEditTierModal();
});

document.getElementById('btn-delete-tier').addEventListener('click', async () => {
  if (!editingOldRank) return;

  const confirmou = confirm(`Excluir a tier "${editingOldRank}"? Os itens voltarão para o Pool.`);
  if (!confirmou) return;

  try {
    const updated = await TierListService.RemoveTier(editingOldRank);
    closeEditTierModal();
    render(updated);
  } catch (err) {
    alert('Erro ao excluir Tier: ' + err);
  }
});

// Salva o título quando o usuário sai do campo (blur)
titleEl.addEventListener('blur', async () => {
  const newTitle = titleEl.textContent.trim() || 'Goti - Go TierMaker';
  titleEl.textContent = newTitle;
  try {
    await TierListService.SetTitle(newTitle);
  } catch (err) {
    console.error('Erro ao atualizar título:', err);
  }
});

// Se apertar Enter enquanto edita o título, confirma em vez de quebrar linha
titleEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    titleEl.blur();
  }
});

// Inicializa a interface
loadState();