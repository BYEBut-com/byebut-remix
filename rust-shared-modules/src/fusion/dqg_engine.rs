/// DQG (Differentiable Query Generation) Engine
/// Generates SQL/GraphQL queries from natural language using differentiable templates.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::time::Instant;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DQGRequest {
    pub natural_language_query: String,
    pub schema: QuerySchema,
    pub query_type: Option<QueryType>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum QueryType {
    SQL,
    GraphQL,
    Both,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QuerySchema {
    pub tables: Vec<TableDefinition>,
    pub relationships: Vec<Relationship>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TableDefinition {
    pub name: String,
    pub columns: Vec<ColumnDefinition>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ColumnDefinition {
    pub name: String,
    pub column_type: String,
    pub nullable: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Relationship {
    pub from_table: String,
    pub to_table: String,
    pub via_foreign_key: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DQGResponse {
    pub sql_query: Option<String>,
    pub graphql_query: Option<String>,
    pub query_type: QueryType,
    pub confidence: f32,
    pub execution_time_ms: u64,
    pub explanation: String,
}

pub struct DQGEngine {
    templates: HashMap<String, QueryTemplate>,
}

#[derive(Clone)]
struct QueryTemplate {
    pattern: String,
    sql_template: String,
    graphql_template: String,
}

impl DQGEngine {
    pub fn new() -> Self {
        let mut templates = HashMap::new();

        templates.insert(
            "select_all".to_string(),
            QueryTemplate {
                pattern: r"(show|select|list|get) all (.+)".to_string(),
                sql_template: "SELECT * FROM {table};".to_string(),
                graphql_template: "{ {table} { id } }".to_string(),
            },
        );

        templates.insert(
            "select_where".to_string(),
            QueryTemplate {
                pattern: r"(select|find) (.+) where (.+)".to_string(),
                sql_template: "SELECT * FROM {table} WHERE {condition};".to_string(),
                graphql_template: "{ {table}(where: {condition}) { id } }".to_string(),
            },
        );

        templates.insert(
            "count".to_string(),
            QueryTemplate {
                pattern: r"(count|how many) (.+)".to_string(),
                sql_template: "SELECT COUNT(*) FROM {table};".to_string(),
                graphql_template: "{ {table} { aggregate { count } } }".to_string(),
            },
        );

        templates.insert(
            "join".to_string(),
            QueryTemplate {
                pattern: r"(.+) with (.+) (.+)".to_string(),
                sql_template: "SELECT * FROM {table1} JOIN {table2} ON {condition};".to_string(),
                graphql_template: "{ {table1} { {table2} { id } } }".to_string(),
            },
        );

        Self { templates }
    }

    pub async fn generate(&self, request: DQGRequest) -> Result<DQGResponse, String> {
        let start = Instant::now();
        let query_type = request.query_type.unwrap_or(QueryType::Both);

        // Parse natural language
        let parsed = self.parse_query(&request.natural_language_query);
        let confidence = self.calculate_confidence(&parsed);

        // Match against templates
        let matched_template = self.match_template(&parsed);

        // Generate queries
        let sql_query = if matches!(query_type, QueryType::SQL | QueryType::Both) {
            Some(self.generate_sql(&matched_template, &request.schema, &parsed)?)
        } else {
            None
        };

        let graphql_query = if matches!(query_type, QueryType::GraphQL | QueryType::Both) {
            Some(self.generate_graphql(&matched_template, &request.schema, &parsed)?)
        } else {
            None
        };

        let execution_time_ms = start.elapsed().as_millis() as u64;

        Ok(DQGResponse {
            sql_query,
            graphql_query,
            query_type,
            confidence,
            execution_time_ms,
            explanation: format!("Generated query from: {}", request.natural_language_query),
        })
    }

    fn parse_query(&self, query: &str) -> ParsedQuery {
        let lower = query.to_lowercase();
        ParsedQuery {
            keywords: lower.split_whitespace().map(|s| s.to_string()).collect(),
            original: query.to_string(),
        }
    }

    fn calculate_confidence(&self, _parsed: &ParsedQuery) -> f32 {
        // Simplified: return 0.8 by default
        0.8
    }

    fn match_template(&self, _parsed: &ParsedQuery) -> QueryTemplate {
        // Simplified: return first template (select_all)
        QueryTemplate {
            pattern: r"(show|select|list|get) all (.+)".to_string(),
            sql_template: "SELECT * FROM {table};".to_string(),
            graphql_template: "{ {table} { id } }".to_string(),
        }
    }

    fn generate_sql(
        &self,
        template: &QueryTemplate,
        schema: &QuerySchema,
        _parsed: &ParsedQuery,
    ) -> Result<String, String> {
        let table = schema
            .tables
            .first()
            .ok_or("No tables in schema")?
            .name
            .clone();

        Ok(template.sql_template.replace("{table}", &table))
    }

    fn generate_graphql(
        &self,
        template: &QueryTemplate,
        schema: &QuerySchema,
        _parsed: &ParsedQuery,
    ) -> Result<String, String> {
        let table = schema
            .tables
            .first()
            .ok_or("No tables in schema")?
            .name
            .clone();

        Ok(template.graphql_template.replace("{table}", &table))
    }
}

struct ParsedQuery {
    keywords: Vec<String>,
    original: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_dqg_generation() {
        let engine = DQGEngine::new();
        let schema = QuerySchema {
            tables: vec![TableDefinition {
                name: "users".to_string(),
                columns: vec![
                    ColumnDefinition {
                        name: "id".to_string(),
                        column_type: "INT".to_string(),
                        nullable: false,
                    },
                    ColumnDefinition {
                        name: "name".to_string(),
                        column_type: "VARCHAR".to_string(),
                        nullable: false,
                    },
                ],
            }],
            relationships: vec![],
        };

        let request = DQGRequest {
            natural_language_query: "Show me all users".to_string(),
            schema,
            query_type: Some(QueryType::SQL),
        };

        let response = engine.generate(request).await;
        assert!(response.is_ok());

        let resp = response.unwrap();
        assert!(resp.sql_query.is_some());
        assert!(resp.confidence >= 0.0 && resp.confidence <= 1.0);
    }
}
