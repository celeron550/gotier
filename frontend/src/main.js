import '../public/style.css'
import * as TierListService from '../bindings/goti/gotier-app/tierlistservice.js';

let draggedItem = null;

let selectedImageName = '';
const selectedImageLabel = document.getElementById('selected-image-label');

// Elementos da tela
const titleEl = document.getElementById('tierlist-title');
const boardEl = document.getElementById('board');
const poolEl = document.getElementById('pool');
const inputTitleEl = document.getElementById('input-item-title');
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
  (state.tiers || []).forEach((tier) => {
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

    // Eventos de Drag-and-Drop na linha da Tier
    members.addEventListener('dragover', (e) => {
      e.preventDefault();
      members.classList.add('drag-over');
    });

    members.addEventListener('dragleave', () => {
      members.classList.remove('drag-over');
    });

    members.addEventListener('drop', async (e) => {
      e.preventDefault();
      members.classList.remove('drag-over');
      if (!draggedItem) return;

      const targetRank = tier.rank;
      const newIndex = (tier.members || []).length;

      try {
        const updated = await TierListService.MoveItem(draggedItem, targetRank, newIndex);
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

    row.appendChild(label);
    row.appendChild(members);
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

// Botão de escolher foto:
document.getElementById('btn-pick-image').addEventListener('click', async () => {
  try {
    const fileName = await TierListService.PickImage();
    if (fileName) {
      selectedImageName = fileName;
      selectedImageLabel.textContent = 'Foto selecionada!';
    }
  } catch (err) {
    console.error('Erro ao escolher imagem:', err);
  }
});

// --- Ações dos Botões ---

document.getElementById('btn-add-item').addEventListener('click', async () => {
  const title = inputTitleEl.value.trim();
  if (!title) return;

  const id = String(Date.now());
  try {
    const updated = await TierListService.AddItem(id, title, selectedImageName);
    inputTitleEl.value = '';
    selectedImageName = '';
    selectedImageLabel.textContent = 'Sem foto';
    render(updated);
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
  editColorInput.value = '#a78bfa'; // Cor padrão inicial
  btnDeleteTier.style.display = 'none'; // Esconde o botão Excluir ao criar
  editModal.classList.remove('hidden');
  editRankInput.focus();
}

function openEditTierModal(tier) {
  isCreatingTier = false;
  editingOldRank = tier.rank;
  modalTitle.textContent = 'Editar Tier';
  editRankInput.value = tier.rank;
  editColorInput.value = tier.color && tier.color.startsWith('#') ? tier.color : '#cccccc';
  btnDeleteTier.style.display = 'inline-block'; // Mostra o botão Excluir ao editar
  editModal.classList.remove('hidden');
  editRankInput.focus();
}

function closeEditTierModal() {
  editingOldRank = null;
  editModal.classList.add('hidden');
}

// Botões do modal
document.getElementById('btn-cancel-edit-tier').addEventListener('click', closeEditTierModal);

document.getElementById('btn-save-edit-tier').addEventListener('click', async () => {
  const newRank = editRankInput.value.trim();
  const newColor = editColorInput.value;
  if (!newRank || !editingOldRank) return;

  try {
    const updated = await TierListService.UpdateTier(editingOldRank, newRank, newColor);
    closeEditTierModal();
    render(updated);
  } catch (err) {
    alert('Erro ao editar Tier: ' + err);
  }
});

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

// Inicializa a interface
loadState();