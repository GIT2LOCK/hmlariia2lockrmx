# Cronograma
## Elevadores: corrigir unidades concluídas
- [x] Derivar conclusão da etapa 8. Instalação Facial, não dos elevadores instalados.
- [x] Oito testes passaram e build OK.
- [ ] Conferir com dados reais: acesso autenticado indisponível no Supabase externo.
## Kanban: melhorias de uso diário
- [ ] Facilitar busca, filtros rápidos, ordenação e navegação das colunas sem alterar regras de chamados.
- [ ] Testar filtros e controles e verificar a página disponível.
## Filas e Equipes: melhorias de uso diário
- [x] Busca por nome/descrição, filtros por status e nível e contagem de resultados.
- [x] Busca de membros e usuários disponíveis, lista de membros com rolagem e nomes legíveis.
- [x] Melhorar estados de carregamento e controles de formulário sem alterar permissões.
- [x] Cinco testes de filtros e interação passaram; página pública sem erros.
- [ ] Conferir com dados reais: acesso autenticado indisponível no Supabase externo.
## AriiaTalk: melhorias de uso diário
- [x] Preservar rascunhos por conversa durante a sessão, sem guardar texto no dispositivo.
- [x] Permitir mensagens em várias linhas, com Enter para enviar e Shift+Enter para quebra de linha.
- [x] Facilitar voltar às últimas mensagens sem interromper a leitura do histórico.
- [x] Testar rascunhos, teclado e regressões do envio; página pública sem erros.
- [ ] Conferir as melhorias em conversa real: acesso autenticado indisponível no Supabase externo.
## AriiaTalk: envio de anexos
- [x] Selecionar arquivo, remover seleção e enviar com legenda opcional na conversa.
- [x] Guardar anexos privados e enviar pela Evolution preservando autoria, assinatura e histórico; funções implantadas.
- [x] Testar validação, envio sem legenda e recuperação em falha: 16 testes passaram.
- [ ] Validar envio WhatsApp real: bloqueado por ausência de sessão autenticada no Supabase externo.
## Filas duplicadas no AriiaTalk
- [x] Excluir filas desativadas da seleção de abertura no AriiaTalk, sem alterar registros ou vínculos históricos.
- [x] Confirmar cinco filas ativas sem duplicação; teste da consulta passou e build OK.
- [ ] Conferir dentro de uma conversa real: bloqueado por ausência de sessão autenticada no Supabase externo.
## AriiaTalk: ações nas mensagens
- [x] Responder com citação e editar o próprio texto enviado pela Evolution, preservando autoria e assinatura.
- [x] Copiar e adicionar sinalizações, notas e marcações internas por técnico; nenhuma anotação vai ao WhatsApp.
- [x] 11 testes passaram; funções implantadas e fluxo visual conferido com respostas simuladas (responder, editar, notas/sinalização e copiar).
- [x] Pontinhos de ação só aparecem no hover, em ícone vertical no canto superior direito do balão (conferido em tela: invisível sem mouse, 4px das bordas ao passar o mouse).
- [x] Etiqueta "Sinalizada" movida para acima do balão, fora dele, sem sobrepor o texto; balão mantém espaço só para os pontinhos (conferido em réplica visual).
- [ ] Validar resposta/edição real no WhatsApp: bloqueado por ausência de sessão autenticada no Supabase externo.
## AriiaTalk: pesquisa na conversa
- [x] Campo "Pesquisar na conversa" no painel do contato, abaixo das observações, com resultados acento-insensíveis.
- [x] Clique no resultado rola até a mensagem no chat e a destaca temporariamente.
- [x] Testes: 3 testes de pesquisa (acento, sem correspondência, mensagens sem texto) passaram; build OK.
- [ ] Validar busca com conversa real: bloqueado por ausência de sessão autenticada no Supabase externo.
## AriiaTalk: edição de contatos
- [x] Adicionar edição de nome, telefone, e-mail e categoria na lista.
- [x] Preservar vínculos e histórico e validar telefone sem máscara.
- [x] Testar e implantar: 3 testes de edição e 5 de regressão passaram; formulário conferido com resposta simulada.
- [ ] Validar edição real com retorno na lista: bloqueado por ausência de sessão autenticada no Supabase externo.

## AriiaTalk: máscara de telefone
- [x] Máscara progressiva nos campos de telefone de cadastro e edição (bloqueia letras, aceita "+" internacional, valida 10–15 dígitos).
- [x] 5 testes da máscara passaram; build OK.
## AriiaTalk: pastas pessoais e filtros
- [x] Restringir listagem, exclusão e associações de pastas ao criador.
- [x] Reorganizar filtros em painel amplo com campos identificados e pastas pessoais.
- [x] Verificar testes e implantação: 7 testes passaram; painel conferido com dados de teste, seleção GoodStorage e sem excesso de largura.
- [ ] Validar isolamento entre contas reais: bloqueado por ausência de sessões autenticadas no Supabase externo.
## AriiaTalk: fotos do WhatsApp
- [x] Consultar fotos pela Evolution com cache e fallback sem foto.
- [x] Exibir ao lado do nome em contatos, conversas ativas e cabeçalho.
- [x] Implantar e verificar testes: 8 passaram; página pública sem erros.
- [ ] Validar fotos reais nas três áreas: bloqueado por ausência de sessão autenticada no Supabase externo.
## AriiaTalk: contatos e reabertura
- [x] Criar aba de contatos com filtros adicionais.
- [x] Ocultar encerradas da lista ativa e preservar histórico ao enviar novamente.
- [x] Verificar testes e fluxo disponível; envio real não verificável sem sessão no Supabase externo.
## AriiaTalk: responsável e assinatura
- [x] Destacar responsável na conversa e na lista.
- [x] Configurar assinatura individual e enviá-la somente no WhatsApp.
- [x] Preservar texto limpo e identificar autor em cada mensagem interna.
- [x] Verificar testes e fluxo disponível: 9 testes passaram; sem sessão para validar envio real (Supabase externo, acesso protegido).

- [x] Restaurar Gantt com datas e status das atividades.
- [x] Ajustar o modal Nova Estrutura e incluir Nova Etapa na aba Etapas.
- [x] Verificar os controles e os testes.

## Cores e leitura do Gantt
- [x] Remover a legenda e colorir o fundo dos próprios eventos do calendário com a cor da etapa.
- [x] Salvar uma cor por etapa e permitir escolhê-la no formulário.
- [x] Aplicar as mesmas cores no calendário e no Gantt, preservando status e atraso.
- [x] Melhorar Gantt com escala ajustável, nomes e datas legíveis e etapas recolhíveis.
- [x] Verificar testes e apresentação do Gantt com dados de teste; sessão autenticada indisponível.- [x] Redesenhar a aba Inventário (painel em grade, chips de status com cor/ícone, filtros destacados, footer de contagem)
- [x] AriiaTalk: grupos registrados automaticamente como contatos (etiqueta Grupo, sem telefone) e reabertos pela lista de contatos
## AriiaTalk: visual do técnico responsável
- [x] Trocar a caixa com rótulo em maiúsculas e select nativo por pílula compacta com avatar de iniciais, nome, chevron e botão "Mim".
- [x] Dropdown com iniciais por técnico, marcação "(você)", item "Eu" quando fora da lista e separador acima de "Sem responsável".
- [x] Conferir em tela: 3 estados (sem responsável, outro técnico, você) com conteúdo centralizado dentro da pílula e mesma altura dos botões vizinhos; prévia temporária removida.
- [ ] Validar com conversa real: bloqueado por ausência de sessão autenticada no Supabase externo.
## AriiaTalk novo (Prompt Master) — sem anexos
- [x] Etapa 1: auditoria e proposta aprovada.
- [x] Etapa 2: tabelas, RLS, acesso só ADMIN/SUPERADMIN (tela + servidor), Evolution v2.3.7 confirmada.
- [x] Etapa 3: central de atendimento (filas com contadores, lista de 30 e chat de 40 com "carregar mais", atribuição com trava, status, prioridade, equipe, notas internas, etiquetas, pastas, favoritas); 4 funções adaptadas e implantadas; código de anexos removido; tela dividida em partes.
- [x] Etapa 3: testes das regras (62 passaram) e conferência visual com dados simulados (9 verificações).
- [ ] Etapa 3: validar com conta real de Administrador e de Viewer na tela; o acesso autenticado não está disponível para mim neste Supabase.
- [x] Etapa 4: aba Chamados na conversa (abrir pelo fluxo de chamados com vínculo automático, vincular existente com busca por número/título/solicitante/unidade/técnico e status, desvincular), histórico do contato (outras conversas e chamados), linha do tempo com atalho para o chamado e atalho para a conversa dentro do chamado (só Administrador/Super Admin); função implantada.
- [x] Etapa 4: 12 testes das regras de vínculo e busca passaram (147 no total) e conferência visual com dados simulados (7 verificações).
- [ ] Etapa 4: validar com conversa e chamado reais; depende de conta real de Administrador e de um número de WhatsApp conectado.
- [x] Etapa 5: Evolution — recebimento ativado automaticamente ao cadastrar o número (sem mídia), aviso e botão quando o recebimento está inativo, telefone e situação do número, equipe por número, desconectar/editar/atualizar todos, janela do QR que fecha sozinha; envio que nunca regride de situação, falha explicada quando o número está desconectado, nova tentativa para envio interrompido, mesma pessoa nunca vira duas conversas; 3 funções implantadas.
- [x] Etapa 5: 9 testes novos das regras (156 no total) e conferência visual da tela de números com dados simulados (8 verificações).
- [ ] Etapa 5: validar com um número real (cadastrar, ler o QR, receber e enviar); depende de conta real de Administrador.
- [x] Etapa 6: otimização — a lista deixa de ser recarregada inteira a cada novidade (um pedido pequeno só com as conversas que mudaram, ao vivo ou na verificação de 20 s), avisos repetidos da própria ação não geram pedido, voltar para a aba não recarrega nada, fotos já consultadas em 24 h não são pedidas de novo, contatos e cadastros ficam guardados por 30 min, registros do servidor só com falhas, sem texto de conversa e sem repetição em massa; 4 funções implantadas.
- [x] Etapa 6: 17 testes novos das regras e conferência na tela com dados simulados (5 verificações, contando os pedidos de cada ação).
- [ ] Etapa 6: medir o consumo com uso real; depende de conta real de Administrador e de um número de WhatsApp conectado.
- [x] Etapa 7: área Indicadores (conversas no período, novas, resoluções, primeira resposta, tempo até resolver, mensagens, chamados pelas conversas, em aberto e sem responsável agora; por dia, status, prioridade, técnico, equipe e número; filtros por período, equipe, técnico, número, status e prioridade) e painel de detalhes ao lado do chat em telas de notebook; função implantada.
- [x] Etapa 7: cálculo conferido num banco de teste com conversas de exemplo, 8 testes novos das regras e conferência na tela com dados simulados (5 verificações, temas claro e escuro).
- [ ] Etapa 7: conferir os indicadores com conversas reais; depende de conta real de Administrador e de um número de WhatsApp conectado.
- [x] Etapa 8: testes do servidor sem banco real — recebimento (acesso pelo segredo, evento repetido, entregas simultâneas, mesma pessoa em uma conversa só, eco de mensagem enviada, reabertura, grupos, anexo sem arquivo, banco fora do ar), envio (recusa do WhatsApp, número desconectado, falha tardia, no máximo 3 tentativas, dois cliques enviam uma vez), atribuição com trava, pastas pessoais e chamados só vinculados: 40 testes novos.
- [x] Etapa 8: testes de acesso nas funções publicadas (9), que revelaram e fecharam uma falha — o servidor aceitava sessão forjada; agora toda sessão é confirmada antes de valer, no AriiaTalk e nos outros 18 serviços que usam a mesma validação (todos republicados).
- [x] Etapa 8: outros módulos — 23 telas abertas como Administrador sem erro, bloqueio do AriiaTalk conferido para Viewer, Usuário e Cliente, 181 testes da tela passando.
- [ ] Etapa 8: confirmar com login real que tudo abre normalmente depois do reforço da validação de sessão; depende de conta real.
- [ ] Depois: nova forma de anexos, a definir com o usuário.

## AriiaTalk × Evolution: anexos sem passar pelo Supabase
- [x] Auditoria: Evolution só é chamada pelo servidor, recebimento por webhook com segredo e sem mídia, duplicidade tratada, nenhum número cadastrado e nenhuma mensagem gravada ainda.
- [ ] Aguardando o usuário: aprovar por onde os arquivos trafegam (serviço no servidor dele, sob demanda) e quem instala esse serviço.
- [ ] Depois da aprovação: serviço de mídia sob demanda com cache, visualização na conversa, envio de anexos, fila de envio com novas tentativas progressivas sem duplicar.
## AriiaTalk: arquivos pelo MinIO do servidor
- [x] Guardar só o caminho do arquivo recebido; mostrar foto, vídeo, áudio e documento direto do MinIO.
- [x] Anexar e enviar arquivo (até 20 MB) direto ao MinIO, com legenda opcional e nova tentativa.
- [x] Testes com MinIO real local e WhatsApp simulado passaram; funções implantadas.
- [x] Endereço, bucket e chaves do MinIO informados.
- [ ] Endereço da API do MinIO informado (com porta) não responde de fora do servidor: precisa de um endereço https público (aguardando o usuário).
- [ ] Ligar o MinIO na Evolution (S3_ENABLED) no servidor do usuário e validar com mensagem real.
