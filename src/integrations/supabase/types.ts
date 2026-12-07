export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      ariiatalk_assinaturas: {
        Row: {
          assinatura: string
          atualizado_em: string
          criado_em: string
          usuario_id: number
        }
        ComputedFields: never
        Insert: {
          assinatura?: string
          atualizado_em?: string
          criado_em?: string
          usuario_id: number
        }
        Update: {
          assinatura?: string
          atualizado_em?: string
          criado_em?: string
          usuario_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "ariiatalk_assinaturas_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: true
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      ariiatalk_contato_notas: {
        Row: {
          contato_id: number
          criado_em: string
          id: string
          texto: string
          usuario_id: number | null
        }
        ComputedFields: never
        Insert: {
          contato_id: number
          criado_em?: string
          id?: string
          texto: string
          usuario_id?: number | null
        }
        Update: {
          contato_id?: number
          criado_em?: string
          id?: string
          texto?: string
          usuario_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ariiatalk_contato_notas_contato_id_fkey"
            columns: ["contato_id"]
            isOneToOne: false
            referencedRelation: "contatos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ariiatalk_contato_notas_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      ariiatalk_conversa_chamados: {
        Row: {
          conversa_id: string
          criado_em: string
          criado_por: number | null
          observacao: string | null
          ticket_id: number
          tipo: string
        }
        ComputedFields: never
        Insert: {
          conversa_id: string
          criado_em?: string
          criado_por?: number | null
          observacao?: string | null
          ticket_id: number
          tipo?: string
        }
        Update: {
          conversa_id?: string
          criado_em?: string
          criado_por?: number | null
          observacao?: string | null
          ticket_id?: number
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "ariiatalk_conversa_chamados_conversa_id_fkey"
            columns: ["conversa_id"]
            isOneToOne: false
            referencedRelation: "ariiatalk_conversas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ariiatalk_conversa_chamados_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ariiatalk_conversa_chamados_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      ariiatalk_conversa_etiquetas: {
        Row: {
          adicionado_em: string
          adicionado_por: number | null
          conversa_id: string
          etiqueta_id: string
        }
        ComputedFields: never
        Insert: {
          adicionado_em?: string
          adicionado_por?: number | null
          conversa_id: string
          etiqueta_id: string
        }
        Update: {
          adicionado_em?: string
          adicionado_por?: number | null
          conversa_id?: string
          etiqueta_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ariiatalk_conversa_etiquetas_adicionado_por_fkey"
            columns: ["adicionado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ariiatalk_conversa_etiquetas_conversa_id_fkey"
            columns: ["conversa_id"]
            isOneToOne: false
            referencedRelation: "ariiatalk_conversas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ariiatalk_conversa_etiquetas_etiqueta_id_fkey"
            columns: ["etiqueta_id"]
            isOneToOne: false
            referencedRelation: "ariiatalk_etiquetas"
            referencedColumns: ["id"]
          },
        ]
      }
      ariiatalk_conversa_pastas: {
        Row: {
          adicionado_em: string
          adicionado_por: number | null
          conversa_id: string
          pasta_id: string
        }
        ComputedFields: never
        Insert: {
          adicionado_em?: string
          adicionado_por?: number | null
          conversa_id: string
          pasta_id: string
        }
        Update: {
          adicionado_em?: string
          adicionado_por?: number | null
          conversa_id?: string
          pasta_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ariiatalk_conversa_pastas_adicionado_por_fkey"
            columns: ["adicionado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ariiatalk_conversa_pastas_conversa_id_fkey"
            columns: ["conversa_id"]
            isOneToOne: false
            referencedRelation: "ariiatalk_conversas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ariiatalk_conversa_pastas_pasta_id_fkey"
            columns: ["pasta_id"]
            isOneToOne: false
            referencedRelation: "ariiatalk_pastas"
            referencedColumns: ["id"]
          },
        ]
      }
      ariiatalk_conversas: {
        Row: {
          atribuido_em: string | null
          atribuido_por: number | null
          atualizado_em: string
          contato_id: number | null
          criado_em: string
          equipe_id: number | null
          foto_consultada_em: string | null
          foto_url: string | null
          id: string
          instancia_id: string
          is_grupo: boolean
          nome_contato: string | null
          primeira_resposta_em: string | null
          prioridade: string
          remote_jid: string
          resolvida_em: string | null
          resolvida_por: number | null
          responsavel_id: number | null
          status: string
          ultima_entrada_em: string | null
          ultima_mensagem: string | null
          ultima_mensagem_em: string | null
        }
        ComputedFields: never
        Insert: {
          atribuido_em?: string | null
          atribuido_por?: number | null
          atualizado_em?: string
          contato_id?: number | null
          criado_em?: string
          equipe_id?: number | null
          foto_consultada_em?: string | null
          foto_url?: string | null
          id?: string
          instancia_id: string
          is_grupo?: boolean
          nome_contato?: string | null
          primeira_resposta_em?: string | null
          prioridade?: string
          remote_jid: string
          resolvida_em?: string | null
          resolvida_por?: number | null
          responsavel_id?: number | null
          status?: string
          ultima_entrada_em?: string | null
          ultima_mensagem?: string | null
          ultima_mensagem_em?: string | null
        }
        Update: {
          atribuido_em?: string | null
          atribuido_por?: number | null
          atualizado_em?: string
          contato_id?: number | null
          criado_em?: string
          equipe_id?: number | null
          foto_consultada_em?: string | null
          foto_url?: string | null
          id?: string
          instancia_id?: string
          is_grupo?: boolean
          nome_contato?: string | null
          primeira_resposta_em?: string | null
          prioridade?: string
          remote_jid?: string
          resolvida_em?: string | null
          resolvida_por?: number | null
          responsavel_id?: number | null
          status?: string
          ultima_entrada_em?: string | null
          ultima_mensagem?: string | null
          ultima_mensagem_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ariiatalk_conversas_atribuido_por_fkey"
            columns: ["atribuido_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ariiatalk_conversas_contato_id_fkey"
            columns: ["contato_id"]
            isOneToOne: false
            referencedRelation: "contatos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ariiatalk_conversas_equipe_id_fkey"
            columns: ["equipe_id"]
            isOneToOne: false
            referencedRelation: "support_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ariiatalk_conversas_instancia_id_fkey"
            columns: ["instancia_id"]
            isOneToOne: false
            referencedRelation: "ariiatalk_instancias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ariiatalk_conversas_resolvida_por_fkey"
            columns: ["resolvida_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ariiatalk_conversas_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      ariiatalk_etiquetas: {
        Row: {
          cor: string | null
          criado_em: string
          criado_por: number | null
          id: string
          nome: string
        }
        ComputedFields: never
        Insert: {
          cor?: string | null
          criado_em?: string
          criado_por?: number | null
          id?: string
          nome: string
        }
        Update: {
          cor?: string | null
          criado_em?: string
          criado_por?: number | null
          id?: string
          nome?: string
        }
        Relationships: [
          {
            foreignKeyName: "ariiatalk_etiquetas_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      ariiatalk_eventos: {
        Row: {
          conversa_id: string
          criado_em: string
          dados: NonNullable<Json>
          id: number
          tipo: string
          usuario_id: number | null
        }
        ComputedFields: never
        Insert: {
          conversa_id: string
          criado_em?: string
          dados?: NonNullable<Json>
          id?: never
          tipo: string
          usuario_id?: number | null
        }
        Update: {
          conversa_id?: string
          criado_em?: string
          dados?: NonNullable<Json>
          id?: never
          tipo?: string
          usuario_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ariiatalk_eventos_conversa_id_fkey"
            columns: ["conversa_id"]
            isOneToOne: false
            referencedRelation: "ariiatalk_conversas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ariiatalk_eventos_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      ariiatalk_instancias: {
        Row: {
          atualizado_em: string
          configuracoes: NonNullable<Json>
          criado_em: string
          equipe_id: number | null
          evolution_instance_name: string
          id: string
          nome: string
          status: string
          telefone: string | null
          ultima_sincronizacao_em: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          configuracoes?: NonNullable<Json>
          criado_em?: string
          equipe_id?: number | null
          evolution_instance_name: string
          id?: string
          nome: string
          status?: string
          telefone?: string | null
          ultima_sincronizacao_em?: string | null
        }
        Update: {
          atualizado_em?: string
          configuracoes?: NonNullable<Json>
          criado_em?: string
          equipe_id?: number | null
          evolution_instance_name?: string
          id?: string
          nome?: string
          status?: string
          telefone?: string | null
          ultima_sincronizacao_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ariiatalk_instancias_equipe_id_fkey"
            columns: ["equipe_id"]
            isOneToOne: false
            referencedRelation: "support_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      ariiatalk_leituras: {
        Row: {
          conversa_id: string
          favorita: boolean
          lido_em: string | null
          usuario_id: number
        }
        ComputedFields: never
        Insert: {
          conversa_id: string
          favorita?: boolean
          lido_em?: string | null
          usuario_id: number
        }
        Update: {
          conversa_id?: string
          favorita?: boolean
          lido_em?: string | null
          usuario_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "ariiatalk_leituras_conversa_id_fkey"
            columns: ["conversa_id"]
            isOneToOne: false
            referencedRelation: "ariiatalk_conversas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ariiatalk_leituras_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      ariiatalk_mensagem_anotacoes: {
        Row: {
          atualizado_em: string
          criado_em: string
          id: string
          marcacao: string
          mensagem_id: string
          nota: string
          sinalizada: boolean
          usuario_id: number
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          criado_em?: string
          id?: string
          marcacao?: string
          mensagem_id: string
          nota?: string
          sinalizada?: boolean
          usuario_id: number
        }
        Update: {
          atualizado_em?: string
          criado_em?: string
          id?: string
          marcacao?: string
          mensagem_id?: string
          nota?: string
          sinalizada?: boolean
          usuario_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "ariiatalk_mensagem_anotacoes_mensagem_id_fkey"
            columns: ["mensagem_id"]
            isOneToOne: false
            referencedRelation: "ariiatalk_mensagens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ariiatalk_mensagem_anotacoes_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      ariiatalk_mensagens: {
        Row: {
          anexo_chave: string | null
          anexo_estado: string | null
          anexo_estado_em: string | null
          anexo_hash: string | null
          anexo_mime: string | null
          anexo_miniatura: string | null
          anexo_nome: string | null
          anexo_tamanho: number | null
          anexo_tipo: string | null
          assinatura: string | null
          autor_nome: string | null
          conteudo: string | null
          conversa_id: string
          criado_em: string
          direcao: string
          editada_em: string | null
          enviada_em: string | null
          enviado_por: number | null
          erro_codigo: string | null
          evolution_key: Json | null
          evolution_message_id: string | null
          id: string
          instancia_id: string
          remetente_jid: string | null
          remetente_nome: string | null
          resposta_mensagem_id: string | null
          resposta_snapshot: Json | null
          status: string
          tentativas: number
          texto_whatsapp: string | null
          tipo: string
        }
        ComputedFields: never
        Insert: {
          anexo_chave?: string | null
          anexo_estado?: string | null
          anexo_estado_em?: string | null
          anexo_hash?: string | null
          anexo_mime?: string | null
          anexo_miniatura?: string | null
          anexo_nome?: string | null
          anexo_tamanho?: number | null
          anexo_tipo?: string | null
          assinatura?: string | null
          autor_nome?: string | null
          conteudo?: string | null
          conversa_id: string
          criado_em?: string
          direcao: string
          editada_em?: string | null
          enviada_em?: string | null
          enviado_por?: number | null
          erro_codigo?: string | null
          evolution_key?: Json | null
          evolution_message_id?: string | null
          id?: string
          instancia_id: string
          remetente_jid?: string | null
          remetente_nome?: string | null
          resposta_mensagem_id?: string | null
          resposta_snapshot?: Json | null
          status?: string
          tentativas?: number
          texto_whatsapp?: string | null
          tipo?: string
        }
        Update: {
          anexo_chave?: string | null
          anexo_estado?: string | null
          anexo_estado_em?: string | null
          anexo_hash?: string | null
          anexo_mime?: string | null
          anexo_miniatura?: string | null
          anexo_nome?: string | null
          anexo_tamanho?: number | null
          anexo_tipo?: string | null
          assinatura?: string | null
          autor_nome?: string | null
          conteudo?: string | null
          conversa_id?: string
          criado_em?: string
          direcao?: string
          editada_em?: string | null
          enviada_em?: string | null
          enviado_por?: number | null
          erro_codigo?: string | null
          evolution_key?: Json | null
          evolution_message_id?: string | null
          id?: string
          instancia_id?: string
          remetente_jid?: string | null
          remetente_nome?: string | null
          resposta_mensagem_id?: string | null
          resposta_snapshot?: Json | null
          status?: string
          tentativas?: number
          texto_whatsapp?: string | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "ariiatalk_mensagens_conversa_id_fkey"
            columns: ["conversa_id"]
            isOneToOne: false
            referencedRelation: "ariiatalk_conversas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ariiatalk_mensagens_enviado_por_fkey"
            columns: ["enviado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ariiatalk_mensagens_instancia_id_fkey"
            columns: ["instancia_id"]
            isOneToOne: false
            referencedRelation: "ariiatalk_instancias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ariiatalk_mensagens_resposta_mensagem_id_fkey"
            columns: ["resposta_mensagem_id"]
            isOneToOne: false
            referencedRelation: "ariiatalk_mensagens"
            referencedColumns: ["id"]
          },
        ]
      }
      ariiatalk_pastas: {
        Row: {
          cor: string | null
          criado_em: string
          criado_por: number
          id: string
          nome: string
        }
        ComputedFields: never
        Insert: {
          cor?: string | null
          criado_em?: string
          criado_por: number
          id?: string
          nome: string
        }
        Update: {
          cor?: string | null
          criado_em?: string
          criado_por?: number
          id?: string
          nome?: string
        }
        Relationships: [
          {
            foreignKeyName: "ariiatalk_pastas_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      ariiatalk_respostas_rapidas: {
        Row: {
          atalho: string
          ativo: boolean
          atualizado_em: string
          categoria: string | null
          conteudo: string
          criado_em: string
          criado_por: number | null
          equipe_id: number | null
          id: string
          titulo: string
        }
        ComputedFields: never
        Insert: {
          atalho: string
          ativo?: boolean
          atualizado_em?: string
          categoria?: string | null
          conteudo: string
          criado_em?: string
          criado_por?: number | null
          equipe_id?: number | null
          id?: string
          titulo: string
        }
        Update: {
          atalho?: string
          ativo?: boolean
          atualizado_em?: string
          categoria?: string | null
          conteudo?: string
          criado_em?: string
          criado_por?: number | null
          equipe_id?: number | null
          id?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "ariiatalk_respostas_rapidas_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ariiatalk_respostas_rapidas_equipe_id_fkey"
            columns: ["equipe_id"]
            isOneToOne: false
            referencedRelation: "support_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      chamados: {
        Row: {
          aberto_por: string | null
          atualizado_em: string | null
          codigo_servico: string | null
          criado_em: string | null
          id: number
          link_id: number
          protocolo: string
          unidade_id: number
        }
        ComputedFields: never
        Insert: {
          aberto_por?: string | null
          atualizado_em?: string | null
          codigo_servico?: string | null
          criado_em?: string | null
          id?: number
          link_id: number
          protocolo: string
          unidade_id: number
        }
        Update: {
          aberto_por?: string | null
          atualizado_em?: string | null
          codigo_servico?: string | null
          criado_em?: string | null
          id?: number
          link_id?: number
          protocolo?: string
          unidade_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "chamados_link_id_fkey"
            columns: ["link_id"]
            isOneToOne: false
            referencedRelation: "links_internet"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_unidade_id_fkey"
            columns: ["unidade_id"]
            isOneToOne: false
            referencedRelation: "unidades"
            referencedColumns: ["id"]
          },
        ]
      }
      cobertura_unidade: {
        Row: {
          criado_em: string | null
          descricao: string | null
          id: number
          tipo: string | null
          unidade_id: number
        }
        ComputedFields: never
        Insert: {
          criado_em?: string | null
          descricao?: string | null
          id?: number
          tipo?: string | null
          unidade_id: number
        }
        Update: {
          criado_em?: string | null
          descricao?: string | null
          id?: number
          tipo?: string | null
          unidade_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "cobertura_unidade_unidade_id_fkey"
            columns: ["unidade_id"]
            isOneToOne: false
            referencedRelation: "unidades"
            referencedColumns: ["id"]
          },
        ]
      }
      contato_unidades: {
        Row: {
          contato_id: number
          criado_em: string
          id: number
          unidade_id: number
        }
        ComputedFields: never
        Insert: {
          contato_id: number
          criado_em?: string
          id?: number
          unidade_id: number
        }
        Update: {
          contato_id?: number
          criado_em?: string
          id?: number
          unidade_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "contato_unidades_contato_id_fkey"
            columns: ["contato_id"]
            isOneToOne: false
            referencedRelation: "contatos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contato_unidades_unidade_id_fkey"
            columns: ["unidade_id"]
            isOneToOne: false
            referencedRelation: "unidades"
            referencedColumns: ["id"]
          },
        ]
      }
      contatos: {
        Row: {
          atualizado_em: string | null
          categoria: string | null
          cobre_empresa_inteira: boolean
          criado_em: string | null
          email: string | null
          empresa_id: number | null
          foto_whatsapp_consultada_em: string | null
          foto_whatsapp_url: string | null
          id: number
          nome: string
          telefone: string | null
          tipo: Database["public"]["Enums"]["tipo_contato"]
          unidade_id: number | null
          whatsapp_grupo_jid: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string | null
          categoria?: string | null
          cobre_empresa_inteira?: boolean
          criado_em?: string | null
          email?: string | null
          empresa_id?: number | null
          foto_whatsapp_consultada_em?: string | null
          foto_whatsapp_url?: string | null
          id?: number
          nome: string
          telefone?: string | null
          tipo: Database["public"]["Enums"]["tipo_contato"]
          unidade_id?: number | null
          whatsapp_grupo_jid?: string | null
        }
        Update: {
          atualizado_em?: string | null
          categoria?: string | null
          cobre_empresa_inteira?: boolean
          criado_em?: string | null
          email?: string | null
          empresa_id?: number | null
          foto_whatsapp_consultada_em?: string | null
          foto_whatsapp_url?: string | null
          id?: number
          nome?: string
          telefone?: string | null
          tipo?: Database["public"]["Enums"]["tipo_contato"]
          unidade_id?: number | null
          whatsapp_grupo_jid?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contatos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contatos_unidade_id_fkey"
            columns: ["unidade_id"]
            isOneToOne: false
            referencedRelation: "unidades"
            referencedColumns: ["id"]
          },
        ]
      }
      dados_abertura_chamado: {
        Row: {
          atualizado_em: string | null
          cnpj_abertura: string | null
          criado_em: string | null
          designacao: string | null
          email_abertura: string | null
          id: number
          link_id: number
          numero_cliente: string | null
          numero_contrato: string | null
          observacoes_abertura: string | null
          razao_social_abertura: string | null
          telefone_abertura: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string | null
          cnpj_abertura?: string | null
          criado_em?: string | null
          designacao?: string | null
          email_abertura?: string | null
          id?: number
          link_id: number
          numero_cliente?: string | null
          numero_contrato?: string | null
          observacoes_abertura?: string | null
          razao_social_abertura?: string | null
          telefone_abertura?: string | null
        }
        Update: {
          atualizado_em?: string | null
          cnpj_abertura?: string | null
          criado_em?: string | null
          designacao?: string | null
          email_abertura?: string | null
          id?: number
          link_id?: number
          numero_cliente?: string | null
          numero_contrato?: string | null
          observacoes_abertura?: string | null
          razao_social_abertura?: string | null
          telefone_abertura?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dados_abertura_chamado_link_id_fkey"
            columns: ["link_id"]
            isOneToOne: false
            referencedRelation: "links_internet"
            referencedColumns: ["id"]
          },
        ]
      }
      domain_rules: {
        Row: {
          ativo: boolean
          atualizado_em: string
          criado_em: string
          default_permissao: string
          domain: string
          empresa_id: number | null
          id: number
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          default_permissao?: string
          domain: string
          empresa_id?: number | null
          id?: number
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          default_permissao?: string
          domain?: string
          empresa_id?: number | null
          id?: number
        }
        Relationships: [
          {
            foreignKeyName: "domain_rules_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      elev_cronograma_atividades: {
        Row: {
          atualizado_em: string
          concluido_em: string | null
          criado_em: string
          data_fim: string | null
          data_inicio: string | null
          descricao: string | null
          etapa_id: number
          id: number
          nome: string
          observacoes: string | null
          ordem: number
          responsavel: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          concluido_em?: string | null
          criado_em?: string
          data_fim?: string | null
          data_inicio?: string | null
          descricao?: string | null
          etapa_id: number
          id?: number
          nome: string
          observacoes?: string | null
          ordem?: number
          responsavel?: string | null
          status?: string
        }
        Update: {
          atualizado_em?: string
          concluido_em?: string | null
          criado_em?: string
          data_fim?: string | null
          data_inicio?: string | null
          descricao?: string | null
          etapa_id?: number
          id?: number
          nome?: string
          observacoes?: string | null
          ordem?: number
          responsavel?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "elev_cronograma_atividades_etapa_id_fkey"
            columns: ["etapa_id"]
            isOneToOne: false
            referencedRelation: "elev_cronograma_etapas"
            referencedColumns: ["id"]
          },
        ]
      }
      elev_cronograma_bloqueios: {
        Row: {
          atualizado_em: string
          criado_em: string
          data_fim: string
          data_inicio: string
          descricao: string | null
          id: number
          projeto_id: number
          tipo: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          criado_em?: string
          data_fim: string
          data_inicio: string
          descricao?: string | null
          id?: number
          projeto_id: number
          tipo?: string
        }
        Update: {
          atualizado_em?: string
          criado_em?: string
          data_fim?: string
          data_inicio?: string
          descricao?: string | null
          id?: number
          projeto_id?: number
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "elev_cronograma_bloqueios_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "elev_cronograma_projetos"
            referencedColumns: ["id"]
          },
        ]
      }
      elev_cronograma_dependencias: {
        Row: {
          atividade_id: number | null
          criado_em: string
          depende_de_atividade_id: number | null
          depende_de_etapa_id: number
          etapa_id: number
          id: number
          tipo: string
        }
        ComputedFields: never
        Insert: {
          atividade_id?: number | null
          criado_em?: string
          depende_de_atividade_id?: number | null
          depende_de_etapa_id: number
          etapa_id: number
          id?: number
          tipo?: string
        }
        Update: {
          atividade_id?: number | null
          criado_em?: string
          depende_de_atividade_id?: number | null
          depende_de_etapa_id?: number
          etapa_id?: number
          id?: number
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "elev_cronograma_dependencias_atividade_id_fkey"
            columns: ["atividade_id"]
            isOneToOne: false
            referencedRelation: "elev_cronograma_atividades"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "elev_cronograma_dependencias_depende_de_atividade_id_fkey"
            columns: ["depende_de_atividade_id"]
            isOneToOne: false
            referencedRelation: "elev_cronograma_atividades"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "elev_cronograma_dependencias_depende_de_etapa_id_fkey"
            columns: ["depende_de_etapa_id"]
            isOneToOne: false
            referencedRelation: "elev_cronograma_etapas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "elev_cronograma_dependencias_etapa_id_fkey"
            columns: ["etapa_id"]
            isOneToOne: false
            referencedRelation: "elev_cronograma_etapas"
            referencedColumns: ["id"]
          },
        ]
      }
      elev_cronograma_etapa_unidades: {
        Row: {
          atualizado_em: string
          criado_em: string
          data_fim: string | null
          data_inicio: string | null
          etapa_id: number
          id: number
          observacoes: string | null
          progresso_manual: number | null
          status: string
          unidade_id: number
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          criado_em?: string
          data_fim?: string | null
          data_inicio?: string | null
          etapa_id: number
          id?: number
          observacoes?: string | null
          progresso_manual?: number | null
          status?: string
          unidade_id: number
        }
        Update: {
          atualizado_em?: string
          criado_em?: string
          data_fim?: string | null
          data_inicio?: string | null
          etapa_id?: number
          id?: number
          observacoes?: string | null
          progresso_manual?: number | null
          status?: string
          unidade_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "elev_cronograma_etapa_unidades_etapa_id_fkey"
            columns: ["etapa_id"]
            isOneToOne: false
            referencedRelation: "elev_cronograma_etapas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "elev_cronograma_etapa_unidades_unidade_id_fkey"
            columns: ["unidade_id"]
            isOneToOne: false
            referencedRelation: "unidades"
            referencedColumns: ["id"]
          },
        ]
      }
      elev_cronograma_etapas: {
        Row: {
          atualizado_em: string
          cor: string | null
          criado_em: string
          criado_por: number | null
          data_fim: string | null
          data_inicio: string | null
          descricao: string | null
          id: number
          nome: string
          ordem: number
          projeto_id: number
          status: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          cor?: string | null
          criado_em?: string
          criado_por?: number | null
          data_fim?: string | null
          data_inicio?: string | null
          descricao?: string | null
          id?: number
          nome: string
          ordem?: number
          projeto_id: number
          status?: string
        }
        Update: {
          atualizado_em?: string
          cor?: string | null
          criado_em?: string
          criado_por?: number | null
          data_fim?: string | null
          data_inicio?: string | null
          descricao?: string | null
          id?: number
          nome?: string
          ordem?: number
          projeto_id?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "elev_cronograma_etapas_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "elev_cronograma_etapas_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "elev_cronograma_projetos"
            referencedColumns: ["id"]
          },
        ]
      }
      elev_cronograma_execucoes: {
        Row: {
          atividade_id: number
          atualizado_em: string
          concluido_em: string | null
          criado_em: string
          data_fim: string | null
          data_inicio: string | null
          etapa_unidade_id: number
          id: number
          observacoes: string | null
          responsavel: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          atividade_id: number
          atualizado_em?: string
          concluido_em?: string | null
          criado_em?: string
          data_fim?: string | null
          data_inicio?: string | null
          etapa_unidade_id: number
          id?: number
          observacoes?: string | null
          responsavel?: string | null
          status?: string
        }
        Update: {
          atividade_id?: number
          atualizado_em?: string
          concluido_em?: string | null
          criado_em?: string
          data_fim?: string | null
          data_inicio?: string | null
          etapa_unidade_id?: number
          id?: number
          observacoes?: string | null
          responsavel?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "elev_cronograma_execucoes_atividade_id_fkey"
            columns: ["atividade_id"]
            isOneToOne: false
            referencedRelation: "elev_cronograma_atividades"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "elev_cronograma_execucoes_etapa_unidade_id_fkey"
            columns: ["etapa_unidade_id"]
            isOneToOne: false
            referencedRelation: "elev_cronograma_etapa_unidades"
            referencedColumns: ["id"]
          },
        ]
      }
      elev_cronograma_faciais: {
        Row: {
          atualizado_em: string
          atualizado_por: number | null
          concluido_em: string | null
          criado_em: string
          descricao: string | null
          etapa_unidade_id: number
          facial_id: number | null
          id: number
          nome: string
          observacoes: string | null
          ordem: number
          pendencias: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: number | null
          concluido_em?: string | null
          criado_em?: string
          descricao?: string | null
          etapa_unidade_id: number
          facial_id?: number | null
          id?: number
          nome: string
          observacoes?: string | null
          ordem?: number
          pendencias?: string | null
          status?: string
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: number | null
          concluido_em?: string | null
          criado_em?: string
          descricao?: string | null
          etapa_unidade_id?: number
          facial_id?: number | null
          id?: number
          nome?: string
          observacoes?: string | null
          ordem?: number
          pendencias?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "elev_cronograma_faciais_atualizado_por_fkey"
            columns: ["atualizado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "elev_cronograma_faciais_etapa_unidade_id_fkey"
            columns: ["etapa_unidade_id"]
            isOneToOne: false
            referencedRelation: "elev_cronograma_etapa_unidades"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "elev_cronograma_faciais_facial_id_fkey"
            columns: ["facial_id"]
            isOneToOne: false
            referencedRelation: "elev_faciais"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "elev_cronograma_faciais_facial_id_fkey"
            columns: ["facial_id"]
            isOneToOne: false
            referencedRelation: "elev_v_elevador_situacao"
            referencedColumns: ["facial_id"]
          },
        ]
      }
      elev_cronograma_movimentacoes: {
        Row: {
          criado_em: string
          de_etapa_id: number | null
          de_etapa_nome: string | null
          id: number
          para_etapa_id: number | null
          para_etapa_nome: string | null
          projeto_id: number
          unidade_id: number
          usuario_id: number | null
          usuario_nome: string | null
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          de_etapa_id?: number | null
          de_etapa_nome?: string | null
          id?: number
          para_etapa_id?: number | null
          para_etapa_nome?: string | null
          projeto_id: number
          unidade_id: number
          usuario_id?: number | null
          usuario_nome?: string | null
        }
        Update: {
          criado_em?: string
          de_etapa_id?: number | null
          de_etapa_nome?: string | null
          id?: number
          para_etapa_id?: number | null
          para_etapa_nome?: string | null
          projeto_id?: number
          unidade_id?: number
          usuario_id?: number | null
          usuario_nome?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "elev_cronograma_movimentacoes_de_etapa_id_fkey"
            columns: ["de_etapa_id"]
            isOneToOne: false
            referencedRelation: "elev_cronograma_etapas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "elev_cronograma_movimentacoes_para_etapa_id_fkey"
            columns: ["para_etapa_id"]
            isOneToOne: false
            referencedRelation: "elev_cronograma_etapas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "elev_cronograma_movimentacoes_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "elev_cronograma_projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "elev_cronograma_movimentacoes_unidade_id_fkey"
            columns: ["unidade_id"]
            isOneToOne: false
            referencedRelation: "unidades"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "elev_cronograma_movimentacoes_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      elev_cronograma_projetos: {
        Row: {
          ativo: boolean
          atualizado_em: string
          criado_em: string
          criado_por: number | null
          data_fim: string | null
          data_inicio: string | null
          descricao: string | null
          id: number
          nome: string
          status: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          criado_por?: number | null
          data_fim?: string | null
          data_inicio?: string | null
          descricao?: string | null
          id?: number
          nome: string
          status?: string
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          criado_por?: number | null
          data_fim?: string | null
          data_inicio?: string | null
          descricao?: string | null
          id?: number
          nome?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "elev_cronograma_projetos_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      elev_elevadores: {
        Row: {
          atualizado_em: string
          checklist: NonNullable<Json>
          criado_em: string
          facial_situacao: Database["public"]["Enums"]["elev_facial_situacao"]
          id: number
          iniciado_em: string | null
          iniciado_por: number | null
          instalado_em: string | null
          instalado_por: number | null
          marca: string | null
          numero_serie: string | null
          observacao: string | null
          status: Database["public"]["Enums"]["elev_status"]
          tipo: string
          unidade_id: number
          validacao_obs: string | null
          validacao_status: Database["public"]["Enums"]["elev_validacao_status"]
          validado_em: string | null
          validado_por: number | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          checklist?: NonNullable<Json>
          criado_em?: string
          facial_situacao?: Database["public"]["Enums"]["elev_facial_situacao"]
          id?: number
          iniciado_em?: string | null
          iniciado_por?: number | null
          instalado_em?: string | null
          instalado_por?: number | null
          marca?: string | null
          numero_serie?: string | null
          observacao?: string | null
          status?: Database["public"]["Enums"]["elev_status"]
          tipo: string
          unidade_id: number
          validacao_obs?: string | null
          validacao_status?: Database["public"]["Enums"]["elev_validacao_status"]
          validado_em?: string | null
          validado_por?: number | null
        }
        Update: {
          atualizado_em?: string
          checklist?: NonNullable<Json>
          criado_em?: string
          facial_situacao?: Database["public"]["Enums"]["elev_facial_situacao"]
          id?: number
          iniciado_em?: string | null
          iniciado_por?: number | null
          instalado_em?: string | null
          instalado_por?: number | null
          marca?: string | null
          numero_serie?: string | null
          observacao?: string | null
          status?: Database["public"]["Enums"]["elev_status"]
          tipo?: string
          unidade_id?: number
          validacao_obs?: string | null
          validacao_status?: Database["public"]["Enums"]["elev_validacao_status"]
          validado_em?: string | null
          validado_por?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "elev_elevadores_iniciado_por_fkey"
            columns: ["iniciado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "elev_elevadores_instalado_por_fkey"
            columns: ["instalado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "elev_elevadores_unidade_id_fkey"
            columns: ["unidade_id"]
            isOneToOne: false
            referencedRelation: "unidades"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "elev_elevadores_validado_por_fkey"
            columns: ["validado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      elev_faciais: {
        Row: {
          atualizado_em: string
          codigo: string
          criado_em: string
          criado_por: number | null
          elevador_id: number | null
          id: number
          instalacao: Database["public"]["Enums"]["elev_facial_instalacao"]
          instalado_em: string | null
          instalado_por: number | null
          marca: string | null
          modelo: string | null
          numero_serie: string | null
          observacao: string | null
          origem_descricao: string | null
          origem_tipo: string | null
          origem_unidade_id: number | null
          presenca: Database["public"]["Enums"]["elev_facial_presenca"]
          unidade_id: number
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          codigo: string
          criado_em?: string
          criado_por?: number | null
          elevador_id?: number | null
          id?: number
          instalacao?: Database["public"]["Enums"]["elev_facial_instalacao"]
          instalado_em?: string | null
          instalado_por?: number | null
          marca?: string | null
          modelo?: string | null
          numero_serie?: string | null
          observacao?: string | null
          origem_descricao?: string | null
          origem_tipo?: string | null
          origem_unidade_id?: number | null
          presenca?: Database["public"]["Enums"]["elev_facial_presenca"]
          unidade_id: number
        }
        Update: {
          atualizado_em?: string
          codigo?: string
          criado_em?: string
          criado_por?: number | null
          elevador_id?: number | null
          id?: number
          instalacao?: Database["public"]["Enums"]["elev_facial_instalacao"]
          instalado_em?: string | null
          instalado_por?: number | null
          marca?: string | null
          modelo?: string | null
          numero_serie?: string | null
          observacao?: string | null
          origem_descricao?: string | null
          origem_tipo?: string | null
          origem_unidade_id?: number | null
          presenca?: Database["public"]["Enums"]["elev_facial_presenca"]
          unidade_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "elev_faciais_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "elev_faciais_elevador_id_fkey"
            columns: ["elevador_id"]
            isOneToOne: false
            referencedRelation: "elev_elevadores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "elev_faciais_elevador_id_fkey"
            columns: ["elevador_id"]
            isOneToOne: false
            referencedRelation: "elev_v_elevador_situacao"
            referencedColumns: ["elevador_id"]
          },
          {
            foreignKeyName: "elev_faciais_instalado_por_fkey"
            columns: ["instalado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "elev_faciais_origem_unidade_id_fkey"
            columns: ["origem_unidade_id"]
            isOneToOne: false
            referencedRelation: "unidades"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "elev_faciais_unidade_id_fkey"
            columns: ["unidade_id"]
            isOneToOne: false
            referencedRelation: "unidades"
            referencedColumns: ["id"]
          },
        ]
      }
      elev_historico: {
        Row: {
          acao: string | null
          criado_em: string
          elevador_id: number | null
          facial_id: number | null
          id: number
          observacao: string | null
          status_anterior: Database["public"]["Enums"]["elev_status"] | null
          status_novo: Database["public"]["Enums"]["elev_status"] | null
          usuario_id: number | null
          valor_anterior: string | null
          valor_novo: string | null
        }
        ComputedFields: never
        Insert: {
          acao?: string | null
          criado_em?: string
          elevador_id?: number | null
          facial_id?: number | null
          id?: number
          observacao?: string | null
          status_anterior?: Database["public"]["Enums"]["elev_status"] | null
          status_novo?: Database["public"]["Enums"]["elev_status"] | null
          usuario_id?: number | null
          valor_anterior?: string | null
          valor_novo?: string | null
        }
        Update: {
          acao?: string | null
          criado_em?: string
          elevador_id?: number | null
          facial_id?: number | null
          id?: number
          observacao?: string | null
          status_anterior?: Database["public"]["Enums"]["elev_status"] | null
          status_novo?: Database["public"]["Enums"]["elev_status"] | null
          usuario_id?: number | null
          valor_anterior?: string | null
          valor_novo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "elev_historico_elevador_id_fkey"
            columns: ["elevador_id"]
            isOneToOne: false
            referencedRelation: "elev_elevadores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "elev_historico_elevador_id_fkey"
            columns: ["elevador_id"]
            isOneToOne: false
            referencedRelation: "elev_v_elevador_situacao"
            referencedColumns: ["elevador_id"]
          },
          {
            foreignKeyName: "elev_historico_facial_id_fkey"
            columns: ["facial_id"]
            isOneToOne: false
            referencedRelation: "elev_faciais"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "elev_historico_facial_id_fkey"
            columns: ["facial_id"]
            isOneToOne: false
            referencedRelation: "elev_v_elevador_situacao"
            referencedColumns: ["facial_id"]
          },
          {
            foreignKeyName: "elev_historico_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      elev_lojas: {
        Row: {
          ano_migracao: string | null
          atualizado_em: string
          criado_em: string
          data_prevista: string | null
          estoque_leitoras: number
          lote: string | null
          observacoes: string | null
          unidade_id: number
        }
        ComputedFields: never
        Insert: {
          ano_migracao?: string | null
          atualizado_em?: string
          criado_em?: string
          data_prevista?: string | null
          estoque_leitoras?: number
          lote?: string | null
          observacoes?: string | null
          unidade_id: number
        }
        Update: {
          ano_migracao?: string | null
          atualizado_em?: string
          criado_em?: string
          data_prevista?: string | null
          estoque_leitoras?: number
          lote?: string | null
          observacoes?: string | null
          unidade_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "elev_lojas_unidade_id_fkey"
            columns: ["unidade_id"]
            isOneToOne: true
            referencedRelation: "unidades"
            referencedColumns: ["id"]
          },
        ]
      }
      empresas: {
        Row: {
          atualizado_em: string | null
          cnpj: string | null
          cor: string | null
          criado_em: string | null
          grafana_organization_id: number | null
          id: number
          nome_fantasia: string
          observacoes: string | null
          razao_social: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string | null
          cnpj?: string | null
          cor?: string | null
          criado_em?: string | null
          grafana_organization_id?: number | null
          id?: number
          nome_fantasia: string
          observacoes?: string | null
          razao_social?: string | null
        }
        Update: {
          atualizado_em?: string | null
          cnpj?: string | null
          cor?: string | null
          criado_em?: string | null
          grafana_organization_id?: number | null
          id?: number
          nome_fantasia?: string
          observacoes?: string | null
          razao_social?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "empresas_grafana_organization_id_fkey"
            columns: ["grafana_organization_id"]
            isOneToOne: false
            referencedRelation: "grafana_organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      grafana_access_group_members: {
        Row: {
          criado_em: string
          group_id: number
          id: number
          usuario_id: number
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          group_id: number
          id?: number
          usuario_id: number
        }
        Update: {
          criado_em?: string
          group_id?: number
          id?: number
          usuario_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "grafana_access_group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "grafana_access_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grafana_access_group_members_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      grafana_access_groups: {
        Row: {
          active: boolean
          atualizado_em: string
          criado_em: string
          description: string | null
          id: number
          name: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          atualizado_em?: string
          criado_em?: string
          description?: string | null
          id?: number
          name: string
        }
        Update: {
          active?: boolean
          atualizado_em?: string
          criado_em?: string
          description?: string | null
          id?: number
          name?: string
        }
        Relationships: []
      }
      grafana_automation_rules: {
        Row: {
          active: boolean
          atualizado_em: string
          criado_em: string
          criado_por: number | null
          description: string | null
          graph: NonNullable<Json>
          id: number
          name: string
          priority: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          atualizado_em?: string
          criado_em?: string
          criado_por?: number | null
          description?: string | null
          graph?: NonNullable<Json>
          id?: number
          name: string
          priority?: number
        }
        Update: {
          active?: boolean
          atualizado_em?: string
          criado_em?: string
          criado_por?: number | null
          description?: string | null
          graph?: NonNullable<Json>
          id?: number
          name?: string
          priority?: number
        }
        Relationships: []
      }
      grafana_group_org_permissions: {
        Row: {
          atualizado_em: string
          criado_em: string
          grafana_organization_id: number
          group_id: number
          id: number
          role: Database["public"]["Enums"]["grafana_role"]
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          criado_em?: string
          grafana_organization_id: number
          group_id: number
          id?: number
          role?: Database["public"]["Enums"]["grafana_role"]
        }
        Update: {
          atualizado_em?: string
          criado_em?: string
          grafana_organization_id?: number
          group_id?: number
          id?: number
          role?: Database["public"]["Enums"]["grafana_role"]
        }
        Relationships: [
          {
            foreignKeyName: "grafana_group_org_permissions_grafana_organization_id_fkey"
            columns: ["grafana_organization_id"]
            isOneToOne: false
            referencedRelation: "grafana_organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grafana_group_org_permissions_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "grafana_access_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      grafana_organizations: {
        Row: {
          active: boolean
          atualizado_em: string
          criado_em: string
          grafana_org_id: number
          id: number
          name: string
          slug: string | null
          synced_at: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          atualizado_em?: string
          criado_em?: string
          grafana_org_id: number
          id?: number
          name: string
          slug?: string | null
          synced_at?: string | null
        }
        Update: {
          active?: boolean
          atualizado_em?: string
          criado_em?: string
          grafana_org_id?: number
          id?: number
          name?: string
          slug?: string | null
          synced_at?: string | null
        }
        Relationships: []
      }
      grafana_sync_logs: {
        Row: {
          action: string
          actor_usuario_id: number | null
          criado_em: string
          error_message: string | null
          id: number
          request_payload: Json | null
          response_payload: Json | null
          status: string
          usuario_id: number | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_usuario_id?: number | null
          criado_em?: string
          error_message?: string | null
          id?: number
          request_payload?: Json | null
          response_payload?: Json | null
          status: string
          usuario_id?: number | null
        }
        Update: {
          action?: string
          actor_usuario_id?: number | null
          criado_em?: string
          error_message?: string | null
          id?: number
          request_payload?: Json | null
          response_payload?: Json | null
          status?: string
          usuario_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "grafana_sync_logs_actor_usuario_id_fkey"
            columns: ["actor_usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grafana_sync_logs_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      grafana_user_links: {
        Row: {
          atualizado_em: string
          criado_em: string
          grafana_email: string | null
          grafana_login: string | null
          grafana_user_id: number | null
          id: number
          last_synced_at: string | null
          usuario_id: number
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          criado_em?: string
          grafana_email?: string | null
          grafana_login?: string | null
          grafana_user_id?: number | null
          id?: number
          last_synced_at?: string | null
          usuario_id: number
        }
        Update: {
          atualizado_em?: string
          criado_em?: string
          grafana_email?: string | null
          grafana_login?: string | null
          grafana_user_id?: number | null
          id?: number
          last_synced_at?: string | null
          usuario_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "grafana_user_links_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: true
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      grafana_user_org_permissions: {
        Row: {
          atualizado_em: string
          criado_em: string
          enabled: boolean
          grafana_organization_id: number
          id: number
          role: Database["public"]["Enums"]["grafana_role"]
          usuario_id: number
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          criado_em?: string
          enabled?: boolean
          grafana_organization_id: number
          id?: number
          role?: Database["public"]["Enums"]["grafana_role"]
          usuario_id: number
        }
        Update: {
          atualizado_em?: string
          criado_em?: string
          enabled?: boolean
          grafana_organization_id?: number
          id?: number
          role?: Database["public"]["Enums"]["grafana_role"]
          usuario_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "grafana_user_org_permissions_grafana_organization_id_fkey"
            columns: ["grafana_organization_id"]
            isOneToOne: false
            referencedRelation: "grafana_organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grafana_user_org_permissions_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      inventario_itens: {
        Row: {
          atualizado_em: string
          criado_em: string
          ctrl: boolean
          host_name: string | null
          id: number
          modelo: string
          observacao: string | null
          origem: string
          quantidade: number
          sincronizado_em: string | null
          tipo: string
          unidade_id: number
          zabbix_hostid: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          criado_em?: string
          ctrl?: boolean
          host_name?: string | null
          id?: never
          modelo: string
          observacao?: string | null
          origem?: string
          quantidade?: number
          sincronizado_em?: string | null
          tipo: string
          unidade_id: number
          zabbix_hostid?: string | null
        }
        Update: {
          atualizado_em?: string
          criado_em?: string
          ctrl?: boolean
          host_name?: string | null
          id?: never
          modelo?: string
          observacao?: string | null
          origem?: string
          quantidade?: number
          sincronizado_em?: string | null
          tipo?: string
          unidade_id?: number
          zabbix_hostid?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inventario_itens_unidade_id_fkey"
            columns: ["unidade_id"]
            isOneToOne: false
            referencedRelation: "unidades"
            referencedColumns: ["id"]
          },
        ]
      }
      inventario_unidade: {
        Row: {
          atualizado_em: string
          camera_tipo: string | null
          criado_em: string
          observacoes: string | null
          unidade_id: number
          wan_problemas: boolean
          wan_qtd_links: number | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          camera_tipo?: string | null
          criado_em?: string
          observacoes?: string | null
          unidade_id: number
          wan_problemas?: boolean
          wan_qtd_links?: number | null
        }
        Update: {
          atualizado_em?: string
          camera_tipo?: string | null
          criado_em?: string
          observacoes?: string | null
          unidade_id?: number
          wan_problemas?: boolean
          wan_qtd_links?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "inventario_unidade_unidade_id_fkey"
            columns: ["unidade_id"]
            isOneToOne: true
            referencedRelation: "unidades"
            referencedColumns: ["id"]
          },
        ]
      }
      links_internet: {
        Row: {
          atualizado_em: string | null
          bridge: boolean | null
          canal_atendimento: string | null
          criado_em: string | null
          finalidade: Database["public"]["Enums"]["finalidade_link"] | null
          gateway: string | null
          id: number
          ip_estatico: string | null
          ip_tipo: Database["public"]["Enums"]["ip_tipo"] | null
          ip_visibilidade: Database["public"]["Enums"]["ip_visibilidade"] | null
          mascara: string | null
          nome_link: string | null
          observacoes: string | null
          operadora_id: number
          pppoe_senha: string | null
          pppoe_usuario: string | null
          smart_sigma: boolean | null
          telefone_operadora: string | null
          tipo_autenticacao: string | null
          tipo_link: Database["public"]["Enums"]["tipo_link"] | null
          unidade_id: number
          velocidade_download: string | null
          velocidade_upload: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string | null
          bridge?: boolean | null
          canal_atendimento?: string | null
          criado_em?: string | null
          finalidade?: Database["public"]["Enums"]["finalidade_link"] | null
          gateway?: string | null
          id?: number
          ip_estatico?: string | null
          ip_tipo?: Database["public"]["Enums"]["ip_tipo"] | null
          ip_visibilidade?:
            | Database["public"]["Enums"]["ip_visibilidade"]
            | null
          mascara?: string | null
          nome_link?: string | null
          observacoes?: string | null
          operadora_id: number
          pppoe_senha?: string | null
          pppoe_usuario?: string | null
          smart_sigma?: boolean | null
          telefone_operadora?: string | null
          tipo_autenticacao?: string | null
          tipo_link?: Database["public"]["Enums"]["tipo_link"] | null
          unidade_id: number
          velocidade_download?: string | null
          velocidade_upload?: string | null
        }
        Update: {
          atualizado_em?: string | null
          bridge?: boolean | null
          canal_atendimento?: string | null
          criado_em?: string | null
          finalidade?: Database["public"]["Enums"]["finalidade_link"] | null
          gateway?: string | null
          id?: number
          ip_estatico?: string | null
          ip_tipo?: Database["public"]["Enums"]["ip_tipo"] | null
          ip_visibilidade?:
            | Database["public"]["Enums"]["ip_visibilidade"]
            | null
          mascara?: string | null
          nome_link?: string | null
          observacoes?: string | null
          operadora_id?: number
          pppoe_senha?: string | null
          pppoe_usuario?: string | null
          smart_sigma?: boolean | null
          telefone_operadora?: string | null
          tipo_autenticacao?: string | null
          tipo_link?: Database["public"]["Enums"]["tipo_link"] | null
          unidade_id?: number
          velocidade_download?: string | null
          velocidade_upload?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "links_internet_operadora_id_fkey"
            columns: ["operadora_id"]
            isOneToOne: false
            referencedRelation: "operadoras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "links_internet_unidade_id_fkey"
            columns: ["unidade_id"]
            isOneToOne: false
            referencedRelation: "unidades"
            referencedColumns: ["id"]
          },
        ]
      }
      module_permissions: {
        Row: {
          can_create: boolean
          can_delete: boolean
          can_manage: boolean
          can_update: boolean
          can_view: boolean
          created_at: string
          id: number
          module_key: string
          target_key: string
          target_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          can_create?: boolean
          can_delete?: boolean
          can_manage?: boolean
          can_update?: boolean
          can_view?: boolean
          created_at?: string
          id?: number
          module_key: string
          target_key: string
          target_type: string
          updated_at?: string
        }
        Update: {
          can_create?: boolean
          can_delete?: boolean
          can_manage?: boolean
          can_update?: boolean
          can_view?: boolean
          created_at?: string
          id?: number
          module_key?: string
          target_key?: string
          target_type?: string
          updated_at?: string
        }
        Relationships: []
      }
      nfse_app_logs: {
        Row: {
          acao: string
          arquivo_fonte: string | null
          criado_em: string | null
          detalhes: string | null
          id: number
          ip_local: string | null
          maquina_os: string | null
          status: string
          usuario_id: number | null
        }
        ComputedFields: never
        Insert: {
          acao: string
          arquivo_fonte?: string | null
          criado_em?: string | null
          detalhes?: string | null
          id?: number
          ip_local?: string | null
          maquina_os?: string | null
          status: string
          usuario_id?: number | null
        }
        Update: {
          acao?: string
          arquivo_fonte?: string | null
          criado_em?: string | null
          detalhes?: string | null
          id?: number
          ip_local?: string | null
          maquina_os?: string | null
          status?: string
          usuario_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "nfse_app_logs_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      nfse_app_origem: {
        Row: {
          criado_em: string | null
          origem: string
          usuario_id: number
        }
        ComputedFields: never
        Insert: {
          criado_em?: string | null
          origem?: string
          usuario_id: number
        }
        Update: {
          criado_em?: string | null
          origem?: string
          usuario_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "nfse_app_origem_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: true
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      operadoras: {
        Row: {
          atualizado_em: string | null
          criado_em: string | null
          email: string | null
          id: number
          nome: string
          observacoes: string | null
          telefone: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string | null
          criado_em?: string | null
          email?: string | null
          id?: number
          nome: string
          observacoes?: string | null
          telefone?: string | null
        }
        Update: {
          atualizado_em?: string | null
          criado_em?: string | null
          email?: string | null
          id?: number
          nome?: string
          observacoes?: string | null
          telefone?: string | null
        }
        Relationships: []
      }
      password_reset_tokens: {
        Row: {
          auth_user_id: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          request_ip: string | null
          token_hash: string
          used_at: string | null
          user_agent: string | null
          usuario_id: number | null
        }
        ComputedFields: never
        Insert: {
          auth_user_id?: string | null
          created_at?: string
          email: string
          expires_at: string
          id?: string
          request_ip?: string | null
          token_hash: string
          used_at?: string | null
          user_agent?: string | null
          usuario_id?: number | null
        }
        Update: {
          auth_user_id?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          request_ip?: string | null
          token_hash?: string
          used_at?: string | null
          user_agent?: string | null
          usuario_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "password_reset_tokens_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      sessions: {
        Row: {
          criado_em: string | null
          expires_at: string
          id: number
          ip_address: string | null
          last_activity: string | null
          token: string
          user_agent: string | null
          user_id: number
        }
        ComputedFields: never
        Insert: {
          criado_em?: string | null
          expires_at: string
          id?: number
          ip_address?: string | null
          last_activity?: string | null
          token: string
          user_agent?: string | null
          user_id: number
        }
        Update: {
          criado_em?: string | null
          expires_at?: string
          id?: number
          ip_address?: string | null
          last_activity?: string | null
          token?: string
          user_agent?: string | null
          user_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      support_group_members: {
        Row: {
          ativo: boolean
          criado_em: string
          group_id: number
          id: number
          role_in_group: Database["public"]["Enums"]["support_group_role"]
          usuario_id: number
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          criado_em?: string
          group_id: number
          id?: number
          role_in_group?: Database["public"]["Enums"]["support_group_role"]
          usuario_id: number
        }
        Update: {
          ativo?: boolean
          criado_em?: string
          group_id?: number
          id?: number
          role_in_group?: Database["public"]["Enums"]["support_group_role"]
          usuario_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "support_group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "support_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_group_members_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      support_groups: {
        Row: {
          ativo: boolean
          atualizado_em: string
          criado_em: string
          descricao: string | null
          id: number
          nivel: Database["public"]["Enums"]["ticket_nivel"] | null
          nome: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          descricao?: string | null
          id?: number
          nivel?: Database["public"]["Enums"]["ticket_nivel"] | null
          nome: string
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          descricao?: string | null
          id?: number
          nivel?: Database["public"]["Enums"]["ticket_nivel"] | null
          nome?: string
        }
        Relationships: []
      }
      ticket_attachments: {
        Row: {
          autor_id: number | null
          autor_nome: string | null
          comment_id: number | null
          criado_em: string
          file_name: string
          id: number
          mime_type: string | null
          storage_path: string
          tamanho_bytes: number | null
          ticket_id: number
        }
        ComputedFields: never
        Insert: {
          autor_id?: number | null
          autor_nome?: string | null
          comment_id?: number | null
          criado_em?: string
          file_name: string
          id?: number
          mime_type?: string | null
          storage_path: string
          tamanho_bytes?: number | null
          ticket_id: number
        }
        Update: {
          autor_id?: number | null
          autor_nome?: string | null
          comment_id?: number | null
          criado_em?: string
          file_name?: string
          id?: number
          mime_type?: string | null
          storage_path?: string
          tamanho_bytes?: number | null
          ticket_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "ticket_attachments_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_attachments_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "ticket_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_attachments_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_categorias: {
        Row: {
          ativo: boolean
          atualizado_em: string
          criado_em: string
          id: number
          nome: string
          parent_id: number | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          id?: number
          nome: string
          parent_id?: number | null
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          id?: number
          nome?: string
          parent_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ticket_categorias_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "ticket_categorias"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_comments: {
        Row: {
          autor_id: number | null
          autor_nome: string | null
          conteudo: string
          criado_em: string
          id: number
          interno: boolean
          ticket_id: number
          tipo: Database["public"]["Enums"]["ticket_comment_type"]
        }
        ComputedFields: never
        Insert: {
          autor_id?: number | null
          autor_nome?: string | null
          conteudo: string
          criado_em?: string
          id?: number
          interno?: boolean
          ticket_id: number
          tipo?: Database["public"]["Enums"]["ticket_comment_type"]
        }
        Update: {
          autor_id?: number | null
          autor_nome?: string | null
          conteudo?: string
          criado_em?: string
          id?: number
          interno?: boolean
          ticket_id?: number
          tipo?: Database["public"]["Enums"]["ticket_comment_type"]
        }
        Relationships: [
          {
            foreignKeyName: "ticket_comments_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_comments_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_filas: {
        Row: {
          ativo: boolean
          atualizado_em: string
          criado_em: string
          descricao: string | null
          id: number
          nome: string
          pausa_sla: boolean
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          descricao?: string | null
          id?: number
          nome: string
          pausa_sla?: boolean
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          descricao?: string | null
          id?: number
          nome?: string
          pausa_sla?: boolean
        }
        Relationships: []
      }
      ticket_history: {
        Row: {
          autor_id: number | null
          autor_nome: string | null
          campo: string
          criado_em: string
          id: number
          observacao: string | null
          ticket_id: number
          valor_anterior: string | null
          valor_novo: string | null
        }
        ComputedFields: never
        Insert: {
          autor_id?: number | null
          autor_nome?: string | null
          campo: string
          criado_em?: string
          id?: number
          observacao?: string | null
          ticket_id: number
          valor_anterior?: string | null
          valor_novo?: string | null
        }
        Update: {
          autor_id?: number | null
          autor_nome?: string | null
          campo?: string
          criado_em?: string
          id?: number
          observacao?: string | null
          ticket_id?: number
          valor_anterior?: string | null
          valor_novo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ticket_history_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_history_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_notifications: {
        Row: {
          criado_em: string
          id: number
          lida: boolean
          mensagem: string
          ticket_id: number
          tipo: string
          usuario_id: number
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          id?: number
          lida?: boolean
          mensagem: string
          ticket_id: number
          tipo: string
          usuario_id: number
        }
        Update: {
          criado_em?: string
          id?: number
          lida?: boolean
          mensagem?: string
          ticket_id?: number
          tipo?: string
          usuario_id?: number
        }
        Relationships: []
      }
      ticket_sla_alerts: {
        Row: {
          criado_em: string
          id: number
          notification_id: number | null
          sent_at: string
          sent_to_group_id: number | null
          sent_to_user_id: number | null
          sla_type: string
          threshold: string
          ticket_id: number
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          id?: number
          notification_id?: number | null
          sent_at?: string
          sent_to_group_id?: number | null
          sent_to_user_id?: number | null
          sla_type: string
          threshold: string
          ticket_id: number
        }
        Update: {
          criado_em?: string
          id?: number
          notification_id?: number | null
          sent_at?: string
          sent_to_group_id?: number | null
          sent_to_user_id?: number | null
          sla_type?: string
          threshold?: string
          ticket_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "ticket_sla_alerts_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_sla_business_hours: {
        Row: {
          ativo: boolean
          atualizado_em: string
          criado_em: string
          dias_uteis: number[]
          feriados: NonNullable<Json>
          hora_fim: string
          hora_inicio: string
          id: number
          nome: string
          padrao: boolean
          timezone: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          dias_uteis?: number[]
          feriados?: NonNullable<Json>
          hora_fim?: string
          hora_inicio?: string
          id?: number
          nome?: string
          padrao?: boolean
          timezone?: string
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          dias_uteis?: number[]
          feriados?: NonNullable<Json>
          hora_fim?: string
          hora_inicio?: string
          id?: number
          nome?: string
          padrao?: boolean
          timezone?: string
        }
        Relationships: []
      }
      ticket_sla_pauses: {
        Row: {
          criado_em: string
          duration_minutes: number | null
          fila_id: number | null
          id: number
          motivo: string | null
          observacao: string | null
          paused_at: string
          paused_by: number | null
          resumed_at: string | null
          resumed_by: number | null
          sla_type: string
          status_pausa: string | null
          ticket_id: number
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          duration_minutes?: number | null
          fila_id?: number | null
          id?: number
          motivo?: string | null
          observacao?: string | null
          paused_at?: string
          paused_by?: number | null
          resumed_at?: string | null
          resumed_by?: number | null
          sla_type: string
          status_pausa?: string | null
          ticket_id: number
        }
        Update: {
          criado_em?: string
          duration_minutes?: number | null
          fila_id?: number | null
          id?: number
          motivo?: string | null
          observacao?: string | null
          paused_at?: string
          paused_by?: number | null
          resumed_at?: string | null
          resumed_by?: number | null
          sla_type?: string
          status_pausa?: string | null
          ticket_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "ticket_sla_pauses_fila_id_fkey"
            columns: ["fila_id"]
            isOneToOne: false
            referencedRelation: "ticket_filas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_sla_pauses_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_sla_policies: {
        Row: {
          ativo: boolean
          atualizado_em: string
          business_hours_only: boolean
          categoria_id: number | null
          criado_em: string
          descricao: string | null
          empresa_id: number | null
          first_response_minutes: number
          id: number
          nome: string
          prioridade: string | null
          prioridade_ordem: number
          resolution_minutes: number
          support_group_id: number | null
          tipo_chamado: string | null
          unidade_id: number | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          business_hours_only?: boolean
          categoria_id?: number | null
          criado_em?: string
          descricao?: string | null
          empresa_id?: number | null
          first_response_minutes: number
          id?: number
          nome: string
          prioridade?: string | null
          prioridade_ordem?: number
          resolution_minutes: number
          support_group_id?: number | null
          tipo_chamado?: string | null
          unidade_id?: number | null
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          business_hours_only?: boolean
          categoria_id?: number | null
          criado_em?: string
          descricao?: string | null
          empresa_id?: number | null
          first_response_minutes?: number
          id?: number
          nome?: string
          prioridade?: string | null
          prioridade_ordem?: number
          resolution_minutes?: number
          support_group_id?: number | null
          tipo_chamado?: string | null
          unidade_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ticket_sla_policies_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "ticket_categorias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_sla_policies_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_sla_policies_support_group_id_fkey"
            columns: ["support_group_id"]
            isOneToOne: false
            referencedRelation: "support_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_sla_policies_unidade_id_fkey"
            columns: ["unidade_id"]
            isOneToOne: false
            referencedRelation: "unidades"
            referencedColumns: ["id"]
          },
        ]
      }
      tickets: {
        Row: {
          aguardando_cliente_desde: string | null
          aguardando_cliente_motivo: string | null
          assigned_at: string | null
          assigned_by: number | null
          assigned_group_id: number | null
          ativo: string | null
          atualizado_em: string
          categoria_id: number | null
          codigo: string
          criado_em: string
          criado_por: number | null
          data_abertura: string
          data_fechamento: string | null
          data_primeiro_atendimento: string | null
          data_solucao: string | null
          descricao: string | null
          empresa_id: number | null
          fila_id: number | null
          first_response_alert_50_sent: boolean | null
          first_response_alert_75_sent: boolean | null
          first_response_alert_90_sent: boolean | null
          first_response_breach_alert_sent: boolean | null
          first_response_by: number | null
          first_response_due_at: string | null
          first_response_sla_status: string | null
          id: number
          link_id: number | null
          motivo_encerramento: string | null
          motivo_encerramento_outro: string | null
          nivel_escalonamento: Database["public"]["Enums"]["ticket_nivel"]
          operadora_id: number | null
          origem: Database["public"]["Enums"]["ticket_origem"]
          prioridade: Database["public"]["Enums"]["ticket_priority"]
          resolution_alert_50_sent: boolean | null
          resolution_alert_75_sent: boolean | null
          resolution_alert_90_sent: boolean | null
          resolution_breach_alert_sent: boolean | null
          resolution_due_at: string | null
          resolution_sla_status: string | null
          resolved_by: number | null
          sla_atendimento_minutos: number | null
          sla_pausa_inicio: string | null
          sla_pausa_total_segundos: number
          sla_pause_reason: string | null
          sla_policy_id: number | null
          sla_solucao_minutos: number | null
          solicitante_email: string | null
          solicitante_emails_extra: string[]
          solicitante_nome: string | null
          solicitante_telefone: string | null
          solucao_aplicada: string | null
          status: Database["public"]["Enums"]["ticket_status"]
          subcategoria_id: number | null
          tecnico_id: number | null
          tipo_chamado: string
          titulo: string
          unidade_id: number | null
        }
        ComputedFields: never
        Insert: {
          aguardando_cliente_desde?: string | null
          aguardando_cliente_motivo?: string | null
          assigned_at?: string | null
          assigned_by?: number | null
          assigned_group_id?: number | null
          ativo?: string | null
          atualizado_em?: string
          categoria_id?: number | null
          codigo: string
          criado_em?: string
          criado_por?: number | null
          data_abertura?: string
          data_fechamento?: string | null
          data_primeiro_atendimento?: string | null
          data_solucao?: string | null
          descricao?: string | null
          empresa_id?: number | null
          fila_id?: number | null
          first_response_alert_50_sent?: boolean | null
          first_response_alert_75_sent?: boolean | null
          first_response_alert_90_sent?: boolean | null
          first_response_breach_alert_sent?: boolean | null
          first_response_by?: number | null
          first_response_due_at?: string | null
          first_response_sla_status?: string | null
          id?: number
          link_id?: number | null
          motivo_encerramento?: string | null
          motivo_encerramento_outro?: string | null
          nivel_escalonamento?: Database["public"]["Enums"]["ticket_nivel"]
          operadora_id?: number | null
          origem?: Database["public"]["Enums"]["ticket_origem"]
          prioridade?: Database["public"]["Enums"]["ticket_priority"]
          resolution_alert_50_sent?: boolean | null
          resolution_alert_75_sent?: boolean | null
          resolution_alert_90_sent?: boolean | null
          resolution_breach_alert_sent?: boolean | null
          resolution_due_at?: string | null
          resolution_sla_status?: string | null
          resolved_by?: number | null
          sla_atendimento_minutos?: number | null
          sla_pausa_inicio?: string | null
          sla_pausa_total_segundos?: number
          sla_pause_reason?: string | null
          sla_policy_id?: number | null
          sla_solucao_minutos?: number | null
          solicitante_email?: string | null
          solicitante_emails_extra?: string[]
          solicitante_nome?: string | null
          solicitante_telefone?: string | null
          solucao_aplicada?: string | null
          status?: Database["public"]["Enums"]["ticket_status"]
          subcategoria_id?: number | null
          tecnico_id?: number | null
          tipo_chamado?: string
          titulo: string
          unidade_id?: number | null
        }
        Update: {
          aguardando_cliente_desde?: string | null
          aguardando_cliente_motivo?: string | null
          assigned_at?: string | null
          assigned_by?: number | null
          assigned_group_id?: number | null
          ativo?: string | null
          atualizado_em?: string
          categoria_id?: number | null
          codigo?: string
          criado_em?: string
          criado_por?: number | null
          data_abertura?: string
          data_fechamento?: string | null
          data_primeiro_atendimento?: string | null
          data_solucao?: string | null
          descricao?: string | null
          empresa_id?: number | null
          fila_id?: number | null
          first_response_alert_50_sent?: boolean | null
          first_response_alert_75_sent?: boolean | null
          first_response_alert_90_sent?: boolean | null
          first_response_breach_alert_sent?: boolean | null
          first_response_by?: number | null
          first_response_due_at?: string | null
          first_response_sla_status?: string | null
          id?: number
          link_id?: number | null
          motivo_encerramento?: string | null
          motivo_encerramento_outro?: string | null
          nivel_escalonamento?: Database["public"]["Enums"]["ticket_nivel"]
          operadora_id?: number | null
          origem?: Database["public"]["Enums"]["ticket_origem"]
          prioridade?: Database["public"]["Enums"]["ticket_priority"]
          resolution_alert_50_sent?: boolean | null
          resolution_alert_75_sent?: boolean | null
          resolution_alert_90_sent?: boolean | null
          resolution_breach_alert_sent?: boolean | null
          resolution_due_at?: string | null
          resolution_sla_status?: string | null
          resolved_by?: number | null
          sla_atendimento_minutos?: number | null
          sla_pausa_inicio?: string | null
          sla_pausa_total_segundos?: number
          sla_pause_reason?: string | null
          sla_policy_id?: number | null
          sla_solucao_minutos?: number | null
          solicitante_email?: string | null
          solicitante_emails_extra?: string[]
          solicitante_nome?: string | null
          solicitante_telefone?: string | null
          solucao_aplicada?: string | null
          status?: Database["public"]["Enums"]["ticket_status"]
          subcategoria_id?: number | null
          tecnico_id?: number | null
          tipo_chamado?: string
          titulo?: string
          unidade_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "tickets_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "ticket_categorias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_fila_id_fkey"
            columns: ["fila_id"]
            isOneToOne: false
            referencedRelation: "ticket_filas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_link_id_fkey"
            columns: ["link_id"]
            isOneToOne: false
            referencedRelation: "links_internet"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_operadora_id_fkey"
            columns: ["operadora_id"]
            isOneToOne: false
            referencedRelation: "operadoras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_sla_policy_fk"
            columns: ["sla_policy_id"]
            isOneToOne: false
            referencedRelation: "ticket_sla_policies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_subcategoria_id_fkey"
            columns: ["subcategoria_id"]
            isOneToOne: false
            referencedRelation: "ticket_categorias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_tecnico_id_fkey"
            columns: ["tecnico_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_unidade_id_fkey"
            columns: ["unidade_id"]
            isOneToOne: false
            referencedRelation: "unidades"
            referencedColumns: ["id"]
          },
        ]
      }
      unidades: {
        Row: {
          abreviacao: string | null
          antiga_razao: string | null
          atualizado_em: string | null
          bairro: string | null
          cep: string | null
          cidade: string | null
          cnpj: string | null
          codigo_unidade: string | null
          complemento: string | null
          contato_nome: string | null
          criado_em: string | null
          ddns: string | null
          ddns_senha: string | null
          ddns_usuario: string | null
          email: string | null
          email_regional: string | null
          empresa_id: number
          estado: string | null
          hostname: string | null
          id: number
          logradouro: string | null
          nome_antigo: string | null
          nome_unidade: string
          numero: string | null
          observacoes: string | null
          rede_default: string | null
          telefone: string | null
          wifi_antenas: boolean | null
        }
        ComputedFields: never
        Insert: {
          abreviacao?: string | null
          antiga_razao?: string | null
          atualizado_em?: string | null
          bairro?: string | null
          cep?: string | null
          cidade?: string | null
          cnpj?: string | null
          codigo_unidade?: string | null
          complemento?: string | null
          contato_nome?: string | null
          criado_em?: string | null
          ddns?: string | null
          ddns_senha?: string | null
          ddns_usuario?: string | null
          email?: string | null
          email_regional?: string | null
          empresa_id: number
          estado?: string | null
          hostname?: string | null
          id?: number
          logradouro?: string | null
          nome_antigo?: string | null
          nome_unidade: string
          numero?: string | null
          observacoes?: string | null
          rede_default?: string | null
          telefone?: string | null
          wifi_antenas?: boolean | null
        }
        Update: {
          abreviacao?: string | null
          antiga_razao?: string | null
          atualizado_em?: string | null
          bairro?: string | null
          cep?: string | null
          cidade?: string | null
          cnpj?: string | null
          codigo_unidade?: string | null
          complemento?: string | null
          contato_nome?: string | null
          criado_em?: string | null
          ddns?: string | null
          ddns_senha?: string | null
          ddns_usuario?: string | null
          email?: string | null
          email_regional?: string | null
          empresa_id?: number
          estado?: string | null
          hostname?: string | null
          id?: number
          logradouro?: string | null
          nome_antigo?: string | null
          nome_unidade?: string
          numero?: string | null
          observacoes?: string | null
          rede_default?: string | null
          telefone?: string | null
          wifi_antenas?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "unidades_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      user_audit_log: {
        Row: {
          acao: string
          actor_usuario_id: number | null
          created_at: string
          detalhe: Json | null
          id: number
          usuario_id: number
        }
        ComputedFields: never
        Insert: {
          acao: string
          actor_usuario_id?: number | null
          created_at?: string
          detalhe?: Json | null
          id?: number
          usuario_id: number
        }
        Update: {
          acao?: string
          actor_usuario_id?: number | null
          created_at?: string
          detalhe?: Json | null
          id?: number
          usuario_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "user_audit_log_actor_usuario_id_fkey"
            columns: ["actor_usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_audit_log_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      user_preferences: {
        Row: {
          theme: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          theme?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          theme?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_sync_status: {
        Row: {
          last_grafana_sync_at: string | null
          last_grafana_sync_error: string | null
          last_grafana_sync_payload: Json | null
          last_grafana_sync_status: string | null
          updated_at: string
          usuario_id: number
        }
        ComputedFields: never
        Insert: {
          last_grafana_sync_at?: string | null
          last_grafana_sync_error?: string | null
          last_grafana_sync_payload?: Json | null
          last_grafana_sync_status?: string | null
          updated_at?: string
          usuario_id: number
        }
        Update: {
          last_grafana_sync_at?: string | null
          last_grafana_sync_error?: string | null
          last_grafana_sync_payload?: Json | null
          last_grafana_sync_status?: string | null
          updated_at?: string
          usuario_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "user_sync_status_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: true
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      user_tab_permissions: {
        Row: {
          allowed: boolean
          created_at: string
          id: string
          tab_key: string
          updated_at: string
          usuario_id: number
        }
        ComputedFields: never
        Insert: {
          allowed?: boolean
          created_at?: string
          id?: string
          tab_key: string
          updated_at?: string
          usuario_id: number
        }
        Update: {
          allowed?: boolean
          created_at?: string
          id?: string
          tab_key?: string
          updated_at?: string
          usuario_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "user_tab_permissions_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      usuarios: {
        Row: {
          access_scope: Database["public"]["Enums"]["access_scope"]
          assinatura_email: string | null
          assinatura_email_url: string | null
          ativo: boolean | null
          atualizado_em: string | null
          auth_user_id: string | null
          avatar_url: string | null
          criado_em: string | null
          email: string
          empresa_id: number | null
          id: number
          nome: string
          permissao: string
          permissao_manual: boolean
          senha_hash: string | null
          telefone: string | null
          tema: string
          totp_enabled: boolean | null
          totp_secret: string | null
          zabbix_token_z1: string | null
          zabbix_token_z2: string | null
        }
        ComputedFields: never
        Insert: {
          access_scope?: Database["public"]["Enums"]["access_scope"]
          assinatura_email?: string | null
          assinatura_email_url?: string | null
          ativo?: boolean | null
          atualizado_em?: string | null
          auth_user_id?: string | null
          avatar_url?: string | null
          criado_em?: string | null
          email: string
          empresa_id?: number | null
          id?: number
          nome: string
          permissao?: string
          permissao_manual?: boolean
          senha_hash?: string | null
          telefone?: string | null
          tema?: string
          totp_enabled?: boolean | null
          totp_secret?: string | null
          zabbix_token_z1?: string | null
          zabbix_token_z2?: string | null
        }
        Update: {
          access_scope?: Database["public"]["Enums"]["access_scope"]
          assinatura_email?: string | null
          assinatura_email_url?: string | null
          ativo?: boolean | null
          atualizado_em?: string | null
          auth_user_id?: string | null
          avatar_url?: string | null
          criado_em?: string | null
          email?: string
          empresa_id?: number | null
          id?: number
          nome?: string
          permissao?: string
          permissao_manual?: boolean
          senha_hash?: string | null
          telefone?: string | null
          tema?: string
          totp_enabled?: boolean | null
          totp_secret?: string | null
          zabbix_token_z1?: string | null
          zabbix_token_z2?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "usuarios_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      zabbix_contatos: {
        Row: {
          atualizado_em: string | null
          criado_em: string | null
          id: number
          prefixo: string
          primeiro_contato_nome: string | null
          primeiro_contato_telefone: string | null
          responsavel_nome: string | null
          responsavel_telefone: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string | null
          criado_em?: string | null
          id?: number
          prefixo: string
          primeiro_contato_nome?: string | null
          primeiro_contato_telefone?: string | null
          responsavel_nome?: string | null
          responsavel_telefone?: string | null
        }
        Update: {
          atualizado_em?: string | null
          criado_em?: string | null
          id?: number
          prefixo?: string
          primeiro_contato_nome?: string | null
          primeiro_contato_telefone?: string | null
          responsavel_nome?: string | null
          responsavel_telefone?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      elev_v_elevador_situacao: {
        Row: {
          elevador_id: number | null
          facial_codigo: string | null
          facial_id: number | null
          facial_instalacao: string | null
          facial_situacao: string | null
          situacao: string | null
          status: string | null
          unidade_id: number | null
          validacao_status: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "elev_elevadores_unidade_id_fkey"
            columns: ["unidade_id"]
            isOneToOne: false
            referencedRelation: "unidades"
            referencedColumns: ["id"]
          },
        ]
      }
      elev_v_unidade_resumo: {
        Row: {
          com_facial: number | null
          elevadores: number | null
          faciais_aguardando: number | null
          faciais_instalados: number | null
          faciais_presentes: number | null
          faciais_sem_elevador: number | null
          instalados: number | null
          nao_validados: number | null
          necessita_compra: number | null
          pendentes: number | null
          sem_facial: number | null
          unidade_id: number | null
          validados: number | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      apply_domain_rule: { Args: { _usuario_id: number }; Returns: Json }
      current_ariia_empresa_id: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      current_ariia_role: { Args: Record<PropertyKey, never>; Returns: string }
      custom_access_token_hook: { Args: { event: Json }; Returns: Json }
      fn_admin_zabbix_tokens: {
        Args: Record<PropertyKey, never>
        Returns: {
          usuario_id: number
          zabbix_token_z1: string
          zabbix_token_z2: string
        }[]
      }
      fn_ariiatalk_claim_attachment: { Args: { _id: string }; Returns: boolean }
      fn_ariiatalk_contadores: { Args: { _usuario_id: number }; Returns: Json }
      fn_ariiatalk_indicadores: {
        Args: {
          _ate: string
          _de: string
          _equipe_id?: number
          _instancia_id?: string
          _prioridade?: string
          _responsavel_id?: number
          _status?: string
        }
        Returns: Json
      }
      fn_ariiatalk_listar: {
        Args: {
          _busca?: string
          _conversa_id?: string
          _cursor_em?: string
          _cursor_id?: string
          _equipe_id?: number
          _etiqueta_id?: string
          _fila?: string
          _ids?: string[]
          _instancia_id?: string
          _limite?: number
          _pasta_id?: string
          _prioridade?: string
          _usuario_id: number
        }
        Returns: Json
      }
      fn_ariiatalk_nao_lidas: {
        Args: { _conversa_ids: string[]; _usuario_id: number }
        Returns: {
          conversa_id: string
          nao_lidas: number
        }[]
      }
      fn_can_view_ticket: { Args: { _ticket_id: number }; Returns: boolean }
      fn_cliente_encerrar_ticket: {
        Args: { _ticket_id: number }
        Returns: Json
      }
      fn_current_usuario: {
        Args: Record<PropertyKey, never>
        Returns: {
          empresa_id: number
          id: number
          permissao: string
        }[]
      }
      fn_dashboard_by_fila: {
        Args: Record<PropertyKey, never>
        Returns: {
          fila_id: number
          fila_nome: string
          total: number
        }[]
      }
      fn_dashboard_by_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          status: string
          total: number
        }[]
      }
      fn_dashboard_current_usuario: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: number
          permissao: string
        }[]
      }
      fn_dashboard_kpis: { Args: { _from: string; _to: string }; Returns: Json }
      fn_dashboard_pontos_atencao: {
        Args: Record<PropertyKey, never>
        Returns: {
          codigo: string
          data_abertura: string
          id: number
          motivo: string
          pct_sla: number
          prioridade: string
          resolution_due_at: string
          resolution_sla_status: string
          status: string
          tecnico_nome: string
          titulo: string
        }[]
      }
      fn_dashboard_serie_diaria: {
        Args: { _from: string; _to: string }
        Returns: {
          abertos: number
          dia: string
          fechados: number
        }[]
      }
      fn_dashboard_tecnicos: {
        Args: { _from: string; _to: string }
        Returns: {
          abertos: number
          aguardando_cliente: number
          avatar_url: string
          em_atendimento: number
          fechados_periodo: number
          sla_cumprido: number
          sla_violado: number
          tecnico_id: number
          tecnico_nome: string
          tma_minutos: number
          tms_minutos: number
        }[]
      }
      fn_dashboard_ticket_ids: {
        Args: Record<PropertyKey, never>
        Returns: {
          ticket_id: number
        }[]
      }
      fn_delete_usuario_cascade: {
        Args: { _usuario_id: number }
        Returns: Json
      }
      fn_delete_usuario_cascade_guard: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      fn_elev_is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      fn_elev_is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      fn_elev_uid: { Args: Record<PropertyKey, never>; Returns: number }
      fn_find_sla_policy: {
        Args: {
          _categoria_id: number
          _empresa_id: number
          _prioridade: string
          _support_group_id: number
          _tipo: string
          _unidade_id: number
        }
        Returns: {
          ativo: boolean
          atualizado_em: string
          business_hours_only: boolean
          categoria_id: number | null
          criado_em: string
          descricao: string | null
          empresa_id: number | null
          first_response_minutes: number
          id: number
          nome: string
          prioridade: string | null
          prioridade_ordem: number
          resolution_minutes: number
          support_group_id: number | null
          tipo_chamado: string | null
          unidade_id: number | null
        }
        SetofOptions: {
          from: "*"
          to: "ticket_sla_policies"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      fn_my_zabbix_tokens: {
        Args: Record<PropertyKey, never>
        Returns: {
          usuario_id: number
          zabbix_token_z1: string
          zabbix_token_z2: string
        }[]
      }
      fn_ticket_belongs_to_company: {
        Args: {
          _company_name: string
          _empresa_id: number
          _unidade_id: number
        }
        Returns: boolean
      }
      fn_user_allowed_tabs: {
        Args: { _usuario_id?: number }
        Returns: string[]
      }
      fn_user_context: { Args: Record<PropertyKey, never>; Returns: Json }
      fn_user_in_company_group: {
        Args: { _group_name: string; _usuario_id: number }
        Returns: boolean
      }
      fn_user_in_support_group: {
        Args: { _group_name: string; _usuario_id: number }
        Returns: boolean
      }
      fn_user_module_perms: {
        Args: { _usuario_id: number }
        Returns: {
          can_create: boolean
          can_delete: boolean
          can_manage: boolean
          can_update: boolean
          can_view: boolean
          module_key: string
        }[]
      }
      grafana_effective_permissions: {
        Args: { _usuario_id: number }
        Returns: Json
      }
      grafana_evaluate_automations: {
        Args: { _usuario_id: number }
        Returns: Json
      }
      grafana_set_user_org_role: {
        Args: {
          _grafana_organization_id: number
          _role: string
          _usuario_id: number
        }
        Returns: Json
      }
      is_ariia_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
    }
    Enums: {
      access_scope:
        | "ARIIA_ONLY"
        | "GRAFANA_ONLY"
        | "ARIIA_AND_GRAFANA"
        | "BLOCKED"
      elev_facial_instalacao: "NAO_INICIADA" | "AGUARDANDO" | "INSTALADA"
      elev_facial_presenca: "NAO_IDENTIFICADO" | "PRESENTE" | "NAO_ENCONTRADO"
      elev_facial_situacao:
        | "NAO_IDENTIFICADO"
        | "ENCONTRADO"
        | "NAO_ENCONTRADO"
        | "NECESSITA_COMPRA"
      elev_status: "PENDENTE" | "EM_ANDAMENTO" | "INSTALADO" | "PAUSADO"
      elev_validacao_status: "NAO_VALIDADO" | "VALIDADO"
      finalidade_link: "principal" | "backup"
      grafana_role: "None" | "Viewer" | "Editor" | "Admin"
      ip_tipo: "dinamico" | "fixo"
      ip_visibilidade: "publico" | "privado"
      support_group_role: "MEMBRO" | "COORDENADOR" | "GESTOR"
      ticket_comment_type: "INTERNO" | "CLIENTE" | "AUTOMATICO"
      ticket_nivel: "N1" | "N2" | "N3"
      ticket_origem:
        | "MANUAL"
        | "EMAIL"
        | "TELEFONE"
        | "CHAT"
        | "MONITORAMENTO"
        | "API"
        | "N8N"
      ticket_priority: "CRITICO" | "ALTO" | "MEDIO" | "BAIXO"
      ticket_status:
        | "NOVO"
        | "TRIAGEM"
        | "EM_ATENDIMENTO"
        | "AGUARDANDO_CLIENTE"
        | "AGUARDANDO_OPERADORA"
        | "AGUARDANDO_TERCEIRO"
        | "AGENDADO"
        | "RESOLVIDO"
        | "FECHADO"
        | "CANCELADO"
      tipo_contato: "pessoa" | "responsavel" | "contato"
      tipo_link:
        | "banda_larga"
        | "link_dedicado"
        | "4g"
        | "mpls"
        | "radio"
        | "satelite"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      access_scope: [
        "ARIIA_ONLY",
        "GRAFANA_ONLY",
        "ARIIA_AND_GRAFANA",
        "BLOCKED",
      ],
      elev_facial_instalacao: ["NAO_INICIADA", "AGUARDANDO", "INSTALADA"],
      elev_facial_presenca: ["NAO_IDENTIFICADO", "PRESENTE", "NAO_ENCONTRADO"],
      elev_facial_situacao: [
        "NAO_IDENTIFICADO",
        "ENCONTRADO",
        "NAO_ENCONTRADO",
        "NECESSITA_COMPRA",
      ],
      elev_status: ["PENDENTE", "EM_ANDAMENTO", "INSTALADO", "PAUSADO"],
      elev_validacao_status: ["NAO_VALIDADO", "VALIDADO"],
      finalidade_link: ["principal", "backup"],
      grafana_role: ["None", "Viewer", "Editor", "Admin"],
      ip_tipo: ["dinamico", "fixo"],
      ip_visibilidade: ["publico", "privado"],
      support_group_role: ["MEMBRO", "COORDENADOR", "GESTOR"],
      ticket_comment_type: ["INTERNO", "CLIENTE", "AUTOMATICO"],
      ticket_nivel: ["N1", "N2", "N3"],
      ticket_origem: [
        "MANUAL",
        "EMAIL",
        "TELEFONE",
        "CHAT",
        "MONITORAMENTO",
        "API",
        "N8N",
      ],
      ticket_priority: ["CRITICO", "ALTO", "MEDIO", "BAIXO"],
      ticket_status: [
        "NOVO",
        "TRIAGEM",
        "EM_ATENDIMENTO",
        "AGUARDANDO_CLIENTE",
        "AGUARDANDO_OPERADORA",
        "AGUARDANDO_TERCEIRO",
        "AGENDADO",
        "RESOLVIDO",
        "FECHADO",
        "CANCELADO",
      ],
      tipo_contato: ["pessoa", "responsavel", "contato"],
      tipo_link: [
        "banda_larga",
        "link_dedicado",
        "4g",
        "mpls",
        "radio",
        "satelite",
      ],
    },
  },
} as const
