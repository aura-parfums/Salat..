plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.salat.prayer"
    compileSdk = 35

    defaultConfig {
        val ciVersionCode = (project.findProperty("SALAT_VERSION_CODE") as String?)?.toIntOrNull() ?: 1
        val ciVersionName = (project.findProperty("SALAT_VERSION_NAME") as String?)?.takeIf { it.isNotBlank() } ?: "1.0.0"
        val ciGithubRepo = (project.findProperty("SALAT_GITHUB_REPO") as String?)?.trim()?.takeIf { it.isNotBlank() } ?: "aura-parfums/salat-releases"

        applicationId = "com.salat.prayer"
        minSdk = 24
        targetSdk = 35
        versionCode = ciVersionCode
        versionName = ciVersionName
        resValue("string", "salat_github_repo", ciGithubRepo)

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    signingConfigs {
        create("release") {
            val releaseStoreFile = project.findProperty("SALAT_STORE_FILE") as String?
            val releaseStorePassword = project.findProperty("SALAT_STORE_PASSWORD") as String?
            val releaseKeyAlias = project.findProperty("SALAT_KEY_ALIAS") as String?
            val releaseKeyPassword = project.findProperty("SALAT_KEY_PASSWORD") as String?

            if (!releaseStoreFile.isNullOrBlank()) {
                storeFile = file(releaseStoreFile)
            }
            storePassword = releaseStorePassword
            keyAlias = releaseKeyAlias
            keyPassword = releaseKeyPassword
        }
    }

    buildTypes {
        release {
            signingConfig = signingConfigs.getByName("release")
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    androidResources {
        noCompress += listOf("mp3", "woff", "woff2")
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.webkit:webkit:1.11.0")
    implementation("androidx.core:core-splashscreen:1.0.1")
    implementation("com.google.android.material:material:1.12.0")
    implementation("com.batoulapps.adhan:adhan:1.2.1")
}
