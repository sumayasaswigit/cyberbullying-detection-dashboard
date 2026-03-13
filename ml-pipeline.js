// ml-pipeline.js

const stopwords = new Set(["i", "me", "my", "myself", "we", "our", "ours", "ourselves", "you", "your", "yours", "yourself", "yourselves", "he", "him", "his", "himself", "she", "her", "hers", "herself", "it", "its", "itself", "they", "them", "their", "theirs", "themselves", "what", "which", "who", "whom", "this", "that", "these", "those", "am", "is", "are", "was", "were", "be", "been", "being", "have", "has", "had", "having", "do", "does", "did", "doing", "a", "an", "the", "and", "but", "if", "or", "because", "as", "until", "while", "of", "at", "by", "for", "with", "about", "against", "between", "into", "through", "during", "before", "after", "above", "below", "to", "from", "up", "down", "in", "out", "on", "off", "over", "under", "again", "further", "then", "once", "here", "there", "when", "where", "why", "how", "all", "any", "both", "each", "few", "more", "most", "other", "some", "such", "no", "nor", "not", "only", "own", "same", "so", "than", "too", "very", "s", "t", "can", "will", "just", "don", "should", "now"]);

class MachineLearningPipeline {
    constructor() {
        this.vocabulary = {}; // word -> index
        this.idf = [];        // Index -> IDF score
        this.weights = [];    // Weights for Logistic Regression
        this.bias = 0;        // Bias term
        
        // Configurable hyperparameters
        this.learningRate = 0.1;
        this.epochs = 50;
    }

    /**
     * Step 1: Text Preprocessing
     * Lowercase, remove punctation, remove stopwords
     */
    preprocessText(text) {
        if (!text) return "";
        let cleaned = text.toLowerCase().replace(/[^\w\s]/g, ' ');
        let words = cleaned.split(/\s+/).filter(w => w.length > 0 && !stopwords.has(w));
        return words.join(" ");
    }

    /**
     * Step 2: Build Vocabulary and IDF from training texts
     */
    fitTransformTFIDF(texts) {
        // 1. Calculate Document Frequency (DF)
        let docCount = texts.length;
        let documentFrequencies = {};

        const tokenizedTexts = texts.map(t => {
            const words = t.split(" ");
            const uniqueWords = new Set(words);
            uniqueWords.forEach(w => {
                documentFrequencies[w] = (documentFrequencies[w] || 0) + 1;
            });
            return words;
        });

        // 2. Build Vocabulary (only words appearing at least twice, to reduce noise)
        let vocabIdx = 0;
        for (const [word, count] of Object.entries(documentFrequencies)) {
            if (count > 1 || docCount < 10) { // Keep all if very small dataset
                this.vocabulary[word] = vocabIdx++;
                // 3. Compute Inverse Document Frequency (IDF)
                // standard scikit-learn smoothed formula: log((1+n)/(1+df)) + 1
                this.idf.push(Math.log((1 + docCount) / (1 + count)) + 1);
            }
        }

        const vocabSize = Object.keys(this.vocabulary).length;
        console.log(`[ML Pipeline] Vocabulary built with ${vocabSize} terms.`);

        // 4. Transform to TF-IDF Matrices (represented as sparse or dense arrays)
        return this.transformTFIDF(tokenizedTexts);
    }

    /**
     * Applies existing TFIDF map to new texts (used for Test set or Inference)
     */
    transformTFIDF(tokenizedTexts, isAlreadyTokenized = true) {
        const vocabSize = Object.keys(this.vocabulary).length;
        const matrix = [];

        tokenizedTexts.forEach(text => {
            const words = isAlreadyTokenized ? text : text.split(" ");
            let tf = new Array(vocabSize).fill(0);
            
            // Calculate Term Frequency
            words.forEach(w => {
                if (this.vocabulary[w] !== undefined) {
                    tf[this.vocabulary[w]]++;
                }
            });

            // TF-IDF = TF * IDF
            let vector = new Array(vocabSize).fill(0);
            let normSq = 0;
            
            for (let i = 0; i < vocabSize; i++) {
                if (tf[i] > 0) {
                    // Log normalization TF: 1 + log(tf)
                    let tfLog = 1 + Math.log(tf[i]);
                    let val = tfLog * this.idf[i];
                    vector[i] = val;
                    normSq += val * val;
                }
            }

            // L2 Normalization
            const norm = Math.sqrt(normSq);
            if (norm > 0) {
                for (let i = 0; i < vocabSize; i++) {
                    vector[i] /= norm;
                }
            }
            matrix.push(vector);
        });

        return matrix;
    }

    /**
     * Step 3: Train-Test Split (80/20)
     */
    trainTestSplit(X, y, testSize = 0.2) {
        let indices = Array.from({length: X.length}, (_, i) => i);
        
        // Fisher-Yates shuffle algorithm
        for (let i = indices.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [indices[i], indices[j]] = [indices[j], indices[i]];
        }

        const splitIndex = Math.floor(X.length * (1 - testSize));
        
        const trainIdx = indices.slice(0, splitIndex);
        const testIdx = indices.slice(splitIndex);

        return {
            X_train: trainIdx.map(i => X[i]),
            y_train: trainIdx.map(i => y[i]),
            X_test: testIdx.map(i => X[i]),
            y_test: testIdx.map(i => y[i])
        };
    }

    /**
     * Step 4: Logistic Regression Classifier 
     * using Stochastic Gradient Descent (SGD)
     */
    sigmoid(z) {
        return 1 / (1 + Math.exp(-z));
    }

    trainLogisticRegression(X, y, progressCallback = null) {
        const numSamples = X.length;
        const numFeatures = X[0].length;
        
        // Initialize weights and bias to 0
        this.weights = new Array(numFeatures).fill(0);
        this.bias = 0;

        console.log(`[ML Pipeline] Starting Logistic Regression Training over ${numSamples} samples, ${numFeatures} features...`);

        // Minibatch or SGD
        for (let epoch = 0; epoch < this.epochs; epoch++) {
            let loss = 0;
            
            for (let i = 0; i < numSamples; i++) {
                const x_i = X[i];
                const y_i = y[i];

                // Dot product w*x + b
                let z = this.bias;
                for (let j = 0; j < numFeatures; j++) {
                    z += this.weights[j] * x_i[j];
                }

                const prediction = this.sigmoid(z);

                // Binary Cross Entropy Loss calculation for monitoring
                // loss += -y_i * Math.log(prediction + 1e-15) - (1 - y_i) * Math.log(1 - prediction + 1e-15);

                const error = prediction - y_i;

                // Gradient Descent weight update
                for (let j = 0; j < numFeatures; j++) {
                    if (x_i[j] !== 0) {
                        this.weights[j] -= this.learningRate * error * x_i[j];
                    }
                }
                this.bias -= this.learningRate * error;
            }

            if (progressCallback && epoch % 5 === 0) {
                progressCallback(epoch, this.epochs);
            }
        }
        console.log(`[ML Pipeline] Training Complete.`);
    }

    /**
     * Predict Probability of Toxic (1)
     */
    predictProbability(vector) {
        let z = this.bias;
        for (let i = 0; i < this.weights.length; i++) {
            z += this.weights[i] * vector[i];
        }
        return this.sigmoid(z);
    }

    /**
     * Evaluate Model Performance on Test Set
     */
    evaluate(X_test, y_test) {
        let correct = 0;
        let tp = 0, tn = 0, fp = 0, fn = 0;

        for (let i = 0; i < X_test.length; i++) {
            const prob = this.predictProbability(X_test[i]);
            const prediction = prob >= 0.5 ? 1 : 0;
            const actual = y_test[i];

            if (prediction === actual) correct++;

            if (prediction === 1 && actual === 1) tp++;
            if (prediction === 0 && actual === 0) tn++;
            if (prediction === 1 && actual === 0) fp++;
            if (prediction === 0 && actual === 1) fn++;
        }

        const accuracy = correct / X_test.length;
        const precision = tp / (tp + fp) || 0;
        const recall = tp / (tp + fn) || 0;
        const f1 = 2 * (precision * recall) / (precision + recall) || 0;

        return { 
            accuracy, 
            precision, 
            recall, 
            f1, 
            confusion_matrix: { tp, tn, fp, fn } 
        };
    }
}
