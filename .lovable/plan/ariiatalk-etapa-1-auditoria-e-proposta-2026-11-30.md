# AriiaTalk — Etapa 1: auditoria e proposta

Segui o prompt: esta é a etapa de auditoria. Nada foi alterado no banco nem no código. Aprovando, começo pela Etapa 2.

## O que encontrei

- **Banco:** nenhuma tabela `ariiatalk_*` existe hoje, nem a área de arquivos do AriiaTalk. O módulo está sem dados; a tela e as 4 funções do servidor continuam no projeto, apontando para tabelas que não existem mais.
- **Perfis reais:** `usuarios.permissao` com `SUPERADMIN` (3), `ADMIN` (2), `VIEWER` (1) e `CLIENTE` (9). Administrador = `ADMIN`, Super Admin = `SUPERADMIN`.
- **Acesso atual do AriiaTalk:** liberado para qualquer usuário @2lock que não seja cliente, com exceções por aba. Isso diverge do prompt e será trocado.
- **Contatos:** a tabela `contatos` já tem nome, telefone, e-mail, empresa, unidade, categoria, foto do WhatsApp e identificador de grupo. Será reutilizada.
- **Equipes e filas:** `support_groups` + `support_group_members` (NOC, N1, N2, N3, SOC) já são espelhadas em `ticket_filas`. Serão reutilizadas.
- **Chamados:** `tickets` já tem solicitante (nome, e-mail, telefone) e origem. A criação passa por `save-ticket`, que será a única porta usada.
- **Evolution API:** endereço e chave já ficam só no servidor. A versão instalada eu só consigo confirmar chamando a API na Etapa 2; antes disso não vou presumir endpoints.

## Arquitetura

```text
Navegador (só ADMIN / SUPERADMIN)
   │  sessão Ariia
   ▼
Edge Functions ariiatalk-*  ── valida perfil no banco ──►  Postgres (tabelas ariiatalk_*, RLS fechada)
   │                                                          ▲
   ▼                                                          │
Evolution API  ───────── webhook assinado ────────────────────┘
```

O navegador nunca fala com a Evolution nem lê as tabelas direto.

## Controle de acesso (ADMIN e SUPERADMIN apenas)

- Menu, atalhos, notificações e contadores ocultos para os demais perfis.
- Rota `/dashboard/ariiatalk` bloqueada por URL direta.
- Uma única verificação no servidor, usada por todas as funções `ariiatalk-*`: lê `permissao` e `ativo` do banco pela sessão; nunca confia no que o navegador envia.
- RLS ligada em todas as tabelas novas, sem nenhuma política aberta.
- Testes automáticos: SUPERADMIN e ADMIN entram; VIEWER, CLIENTE e sem sessão recebem bloqueio, inclusive em chamada direta ao servidor.

## Tabelas

**Reutilizadas, sem duplicar:** `usuarios`, `contatos`, `empresas`, `unidades`, `support_groups`, `support_group_members`, `tickets`.

**Novas:**

| Tabela | Para quê |
|---|---|
| `ariiatalk_instancias` | Números de WhatsApp: nome, status, equipe, última sincronização |
| `ariiatalk_conversas` | Contato, instância, responsável, equipe, status, prioridade, favorita, última mensagem |
| `ariiatalk_mensagens` | Mensagens, com identificador externo único, status de envio e tentativas |
| `ariiatalk_leituras` | Não lidas por atendente |
| `ariiatalk_contato_notas` | Observações do contato |
| `ariiatalk_mensagem_anotacoes` | Sinalizações e notas internas |
| `ariiatalk_pastas`, `ariiatalk_conversa_pastas` | Pastas pessoais |
| `ariiatalk_etiquetas`, `ariiatalk_conversa_etiquetas` | Etiquetas |
| `ariiatalk_conversa_chamados` | Vínculo conversa ↔ chamado (vários para vários) |
| `ariiatalk_respostas_rapidas` | Respostas rápidas por categoria e equipe |
| `ariiatalk_eventos` | Histórico: responsável, equipe, status, vínculo de chamado |

**Do prompt, que não vou criar:**
- `ariiatalk_inboxes` — a instância já cumpre esse papel.
- `ariiatalk_equipes` e `ariiatalk_equipe_usuarios` — uso as equipes que já existem.
- `ariiatalk_fila_envio` — a própria mensagem guarda pendente / enviada / falhou e o número de tentativas (máximo 3).

**Índices:** conversas por status, responsável, equipe, instância e contato, todos com a data da última mensagem; mensagens por conversa e data; identificador externo único; vínculos por conversa e por chamado.

**Única mudança em tabela compartilhada (precisa da sua autorização):** uma coluna nova em `usuarios` para a assinatura do WhatsApp. Nada é removido ou renomeado.

## Status e prioridades

- Status: Aberta, Em atendimento, Pendente, Resolvida. Mensagem nova em conversa resolvida reabre a mesma conversa.
- Prioridade: Baixa, Normal, Alta, Urgente.
- Assumir conversa com trava: se outro atendente assumiu primeiro, o segundo recebe aviso em vez de sobrescrever.
- Distribuição: manual por padrão; automática por equipe (menos atendimentos ativos ou sequencial), configurável, só para usuários ativos.

## Chamados

- **Abrir chamado:** formulário pré-preenchido, criação por `save-ticket`, vínculo automático.
- **Vincular chamado:** busca por número, título, solicitante, unidade, status e técnico.
- Cartão do chamado na conversa e atalho para a conversa dentro do chamado.

## Anexos — fora desta fase

- Sem área de arquivos, sem upload, sem download de mídia do WhatsApp.
- Foto, vídeo, áudio ou documento recebido aparece como um aviso "Anexo recebido (foto)", só com tipo e nome. Nenhum arquivo é guardado.
- O clipe de enviar anexo sai da tela. A aba "Arquivos" do painel fica para a fase de anexos.
- A forma antiga (baixar tudo para o Supabase) é removida do código.

## Economia de Supabase

- **Listas:** 30 conversas por vez, 40 mensagens por vez, mais antigas sob demanda, só os campos usados.
- **Contadores das filas:** uma única consulta agregada.
- **Tempo real:** um único canal, só com a tela aberta, só para conversas; fecha ao sair. Substitui as consultas repetidas de hoje.
- **Cache:** equipes, etiquetas, respostas rápidas e contatos guardados na tela, renovados ao editar.
- **Logs:** só falhas, com código e identificador; nunca texto de mensagem nem o corpo do webhook.
- **Webhook:** assinatura validada, evento repetido ignorado pelo identificador externo.
- **Funções:** mantenho as 4 existentes (`conversas`, `mensagens`, `instancias`, `webhook`); relatórios entram como uma ação, sem função nova.

## Tela

Três colunas mais painel recolhível:

1. Filas com contador: Todas, Minhas, Não atribuídas, Não lidas, Em atendimento, Pendentes, Resolvidas, Favoritas, Equipes, Pastas, Instâncias.
2. Lista de conversas com busca, filtros e ordenação.
3. Chat: mensagens, notas internas e eventos com aparência distinta; emojis, respostas rápidas, responder mensagem.
4. Painel: Contato, Atendimento, Chamados.

Cores e tema claro/escuro do Ariia. A tela atual, de mais de 2 mil linhas num arquivo só, é dividida em partes menores.

Área separada de **Indicadores**: totais por status, por técnico, por equipe, por instância, tempo de primeira resposta e de resolução, chamados originados; filtros por período, equipe, técnico, instância, status e prioridade.

## Ordem de execução após aprovação

1. **Fundação:** tabelas, RLS, acesso ADMIN/SUPERADMIN, confirmação da versão da Evolution.
2. **Central de atendimento:** filas, lista, chat, atribuição, status, prioridade, notas, etiquetas, pastas.
3. **Contatos e chamados:** histórico do contato, abrir e vincular chamado, navegação nos dois sentidos.
4. **Evolution:** envio, recebimento, webhook, duplicidade, falhas, várias instâncias.
5. **Otimização:** paginação, cache, tempo real, logs.
6. **Design e indicadores.**
7. **Testes** de acesso, duplicidade, falhas e dos outros módulos.

Paro ao fim de cada etapa para você validar.

## Detalhes técnicos

- Guard único `requireAriiaTalkAccess` em `_shared`: `ativo` e `permissao in (ADMIN, SUPERADMIN)`; substitui a regra @2lock e as exceções por aba.
- RLS: `ENABLE ROW LEVEL SECURITY` sem políticas para `anon`; leitura de `ariiatalk_conversas` para `authenticated` via `is_ariia_admin()` apenas para o canal Realtime. Se a sessão do navegador não carregar esse perfil, o plano B é uma consulta leve a cada 20 s só com a tela visível.
- Idempotência: `UNIQUE (instancia_id, evolution_message_id)` e `ON CONFLICT DO NOTHING`.
- Assumir conversa: `UPDATE ... WHERE responsavel_id IS NOT DISTINCT FROM <valor visto>`.
- Paginação por cursor (`ultima_mensagem_em, id` e `criado_em, id`).
- Busca em conteúdo de mensagem no servidor, limitada a 50 resultados.
- As migrações antigas do AriiaTalk ficam no histórico; a nova cria tudo do zero com `GRANT` só para `service_role` (mais `SELECT` em conversas para `authenticated`).
