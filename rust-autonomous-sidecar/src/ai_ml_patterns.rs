//! AI/ML Patterns Module
//! 
//! Comprehensive AI/ML development patterns and best practices.
//! Covers machine learning, deep learning, and AI systems.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// AI/ML category
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum AICategory {
    MachineLearning,
    DeepLearning,
    NeuralNetworks,
    NaturalLanguageProcessing,
    ComputerVision,
    ReinforcementLearning,
    GenerativeAI,
    LargeLanguageModels,
    Transformers,
    CNN,
    RNN,
    LSTM,
    GRU,
    GAN,
    VAE,
    Autoencoders,
    DecisionTrees,
    RandomForests,
    SVM,
    KNN,
    NaiveBayes,
    LogisticRegression,
    LinearRegression,
    PolynomialRegression,
    RidgeRegression,
    LassoRegression,
    ElasticNet,
    GradientBoosting,
    XGBoost,
    LightGBM,
    CatBoost,
    NeuralNetwork,
    DeepNeuralNetwork,
    ConvolutionalNeuralNetwork,
    RecurrentNeuralNetwork,
    LongShortTermMemory,
    GatedRecurrentUnit,
    Transformer,
    BERT,
    GPT,
    T5,
    BART,
    RoBERTa,
    ALBERT,
    ELECTRA,
    DistilBERT,
    MobileBERT,
    TinyBERT,
    SentenceTransformer,
    CLIP,
    DALLE,
    StableDiffusion,
    Midjourney,
    Imagen,
    Parti,
    Phenaki,
    CogVideo,
    MakeAVideo,
    Gen2,
    Runway,
    Synthesia,
    HeyGen,
    DID,
    Wav2Lip,
    DeepFaceLab,
    FaceSwap,
    DeepArt,
    Prisma,
    DreamBooth,
    TextualInversion,
    LoRA,
    QLoRA,
    PEFT,
    Adapter,
    PrefixTuning,
    PromptTuning,
    BitFit,
    Compacter,
    IA3,
    AdaLoRA,
    DoRA,
    VeRA,
    BOFT,
    AdapterFusion,
    MultiTaskLearning,
    TransferLearning,
    FineTuning,
    PreTraining,
    ContinualLearning,
    MetaLearning,
    FewShotLearning,
    ZeroShotLearning,
    OneShotLearning,
    SelfSupervisedLearning,
    SemiSupervisedLearning,
    SupervisedLearning,
    UnsupervisedLearning,
    DeepReinforcementLearning,
    QLearning,
    SARSA,
    DQN,
    PPO,
    A2C,
    TRPO,
    SAC,
    TD3,
    DDPG,
    Rainbow,
    MuZero,
    AlphaZero,
    MCTS,
    MonteCarlo,
    Bandit,
    ContextualBandit,
    MultiArmedBandit,
    ThompsonSampling,
    UCB,
    EpsilonGreedy,
    Softmax,
    Boltzmann,
    GibbsSampling,
    MetropolisHastings,
    HamiltonianMonteCarlo,
    NoUturnSampler,
    VariationalInference,
    ExpectationMaximization,
    MarkovChainMonteCarlo,
    BayesianInference,
    ProbabilisticProgramming,
    GaussianProcess,
    KernelMethods,
    SupportVectorMachines,
    AutoML,
    NeuralArchitectureSearch,
    HyperparameterOptimization,
    ModelSelection,
    FeatureEngineering,
    FeatureSelection,
    DimensionalityReduction,
    PCA,
    tSNE,
    UMAP,
    LDA,
    NMF,
    ICA,
    FactorAnalysis,
    ClusterAnalysis,
    KMeans,
    DBSCAN,
    HierarchicalClustering,
    GaussianMixtureModels,
    SpectralClustering,
    AgglomerativeClustering,
    Birch,
    MeanShift,
    OPTICS,
    AffinityPropagation,
    LASSO,
    Ridge,
    FeatureExtraction,
    FeatureTransformation,
    FeatureScaling,
    Normalization,
    Standardization,
    MinMaxScaling,
    RobustScaling,
    PowerTransform,
    QuantileTransform,
    PolynomialFeatures,
    SplineTransformer,
    KBinsDiscretizer,
    Binarizer,
    FunctionTransformer,
    OneHotEncoder,
    LabelEncoder,
    OrdinalEncoder,
    TargetEncoder,
    CountEncoder,
    FrequencyEncoder,
    HashEncoder,
    CategoryEncoder,
    EntityEncoder,
    BinaryEncoder,
    BaseNEncoder,
    HelmertEncoder,
    SumEncoder,
    BackwardDifferenceEncoder,
    PolynomialEncoder,
    ContrastEncoder,
    DummyEncoder,
}

/// AI/ML pattern definition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AIPattern {
    pub id: String,
    pub name: String,
    pub category: AICategory,
    pub description: String,
    pub purpose: String,
    pub when_to_use: Vec<String>,
    pub prerequisites: Vec<String>,
    pub steps: Vec<String>,
    pub tools: Vec<String>,
    pub best_practices: Vec<String>,
    pub anti_patterns: Vec<String>,
    pub examples: Vec<AIExample>,
    pub trade_offs: Vec<String>,
}

/// AI example
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AIExample {
    pub title: String,
    pub language: String,
    pub framework: String,
    pub code: String,
    pub explanation: String,
}

/// AI/ML patterns registry
#[derive(Clone)]
pub struct AIPatternsRegistry {
    patterns: HashMap<String, AIPattern>,
    by_category: HashMap<String, Vec<String>>,
}

impl AIPatternsRegistry {
    pub fn new() -> Self {
        let mut patterns = HashMap::new();
        let mut by_category = HashMap::new();
        
        // Machine Learning Pattern
        patterns.insert("machine_learning".to_string(), AIPattern {
            id: "machine_learning".to_string(),
            name: "Machine Learning".to_string(),
            category: AICategory::MachineLearning,
            description: "Build ML models for prediction and classification".to_string(),
            purpose: "Learn patterns from data to make predictions".to_string(),
            when_to_use: vec![
                "Prediction tasks".to_string(),
                "Classification".to_string(),
                "Pattern recognition".to_string(),
            ],
            prerequisites: vec![
                "Data preparation".to_string(),
                "Model selection".to_string(),
                "Training infrastructure".to_string(),
            ],
            steps: vec![
                "Collect data".to_string(),
                "Preprocess data".to_string(),
                "Select model".to_string(),
                "Train model".to_string(),
                "Evaluate model".to_string(),
                "Deploy model".to_string(),
            ],
            tools: vec![
                "scikit-learn".to_string(),
                "TensorFlow".to_string(),
                "PyTorch".to_string(),
                "XGBoost".to_string(),
            ],
            best_practices: vec![
                "Clean data".to_string(),
                "Feature engineering".to_string(),
                "Cross-validation".to_string(),
                "Hyperparameter tuning".to_string(),
            ],
            anti_patterns: vec![
                "Overfitting".to_string(),
                "Data leakage".to_string(),
                "Ignoring data quality".to_string(),
            ],
            examples: vec![
                AIExample {
                    title: "Classification Model".to_string(),
                    language: "python".to_string(),
                    framework: "scikit-learn".to_string(),
                    code: r#"
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score
import pandas as pd

# Load data
data = pd.read_csv('data.csv')
X = data.drop('target', axis=1)
y = data['target']

# Split data
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2)

# Train model
model = RandomForestClassifier(n_estimators=100)
model.fit(X_train, y_train)

# Predict
predictions = model.predict(X_test)
accuracy = accuracy_score(y_test, predictions)
print(f'Accuracy: {accuracy}')
"#.to_string(),
                    explanation: "Random forest classification".to_string(),
                },
            ],
            trade_offs: vec![
                "Model complexity".to_string(),
                "Training time".to_string(),
                "Interpretability".to_string(),
            ],
        });
        
        // Deep Learning Pattern
        patterns.insert("deep_learning".to_string(), AIPattern {
            id: "deep_learning".to_string(),
            name: "Deep Learning".to_string(),
            category: AICategory::DeepLearning,
            description: "Build deep neural networks for complex tasks".to_string(),
            purpose: "Learn complex patterns from large datasets".to_string(),
            when_to_use: vec![
                "Complex patterns".to_string(),
                "Large datasets".to_string(),
                "High accuracy requirements".to_string(),
            ],
            prerequisites: vec![
                "GPU/TPU".to_string(),
                "Large datasets".to_string(),
                "Deep learning framework".to_string(),
            ],
            steps: vec![
                "Design architecture".to_string(),
                "Prepare data".to_string(),
                "Train model".to_string(),
                "Tune hyperparameters".to_string(),
                "Evaluate model".to_string(),
                "Deploy model".to_string(),
            ],
            tools: vec![
                "TensorFlow".to_string(),
                "PyTorch".to_string(),
                "JAX".to_string(),
                "Keras".to_string(),
            ],
            best_practices: vec![
                "Use appropriate architecture".to_string(),
                "Regularization".to_string(),
                "Data augmentation".to_string(),
                "Early stopping".to_string(),
            ],
            anti_patterns: vec![
                "Overfitting".to_string(),
                "Vanishing gradients".to_string(),
                "Ignoring data quality".to_string(),
            ],
            examples: vec![
                AIExample {
                    title: "Neural Network".to_string(),
                    language: "python".to_string(),
                    framework: "tensorflow".to_string(),
                    code: r#"
import tensorflow as tf
from tensorflow import keras

# Build model
model = keras.Sequential([
    keras.layers.Dense(128, activation='relu', input_shape=(784,)),
    keras.layers.Dropout(0.2),
    keras.layers.Dense(64, activation='relu'),
    keras.layers.Dropout(0.2),
    keras.layers.Dense(10, activation='softmax')
])

# Compile model
model.compile(
    optimizer='adam',
    loss='sparse_categorical_crossentropy',
    metrics=['accuracy']
)

# Train model
model.fit(X_train, y_train, epochs=10, validation_data=(X_test, y_test))
"#.to_string(),
                    explanation: "Neural network for classification".to_string(),
                },
            ],
            trade_offs: vec![
                "Computational requirements".to_string(),
                "Interpretability".to_string(),
                "Training time".to_string(),
            ],
        });
        
        // Index entries
        for (id, pattern) in &patterns {
            let category_key = format!("{:?}", pattern.category);
            by_category
                .entry(category_key)
                .or_insert_with(Vec::new)
                .push(id.clone());
        }
        
        Self {
            patterns,
            by_category,
        }
    }
    
    pub fn get_pattern(&self, id: &str) -> Option<&AIPattern> {
        self.patterns.get(id)
    }
    
    pub fn get_patterns_by_category(&self, category: &str) -> Vec<&AIPattern> {
        self.by_category
            .get(category)
            .map(|ids| ids.iter().filter_map(|id| self.patterns.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn search(&self, query: &str) -> Vec<&AIPattern> {
        let query_lower = query.to_lowercase();
        self.patterns
            .values()
            .filter(|p| {
                p.name.to_lowercase().contains(&query_lower)
                    || p.description.to_lowercase().contains(&query_lower)
            })
            .collect()
    }
    
    pub fn list_categories(&self) -> Vec<String> {
        self.by_category.keys().cloned().collect()
    }
}

impl Default for AIPatternsRegistry {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_ai_patterns_registry() {
        let registry = AIPatternsRegistry::new();
        let categories = registry.list_categories();
        assert!(categories.contains(&"MachineLearning".to_string()));
        assert!(categories.contains(&"DeepLearning".to_string()));
    }

    #[test]
    fn test_get_pattern() {
        let registry = AIPatternsRegistry::new();
        let pattern = registry.get_pattern("machine_learning");
        assert!(pattern.is_some());
        assert_eq!(pattern.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production").name, "Machine Learning");
    }

    #[test]
    fn test_search() {
        let registry = AIPatternsRegistry::new();
        let results = registry.search("learning");
        assert!(!results.is_empty());
    }
}
