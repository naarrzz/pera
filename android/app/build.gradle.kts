plugins {
    id("com.android.application")
}

android {
    namespace = "com.narzalcaide.pera"
    compileSdk = 36
    buildToolsVersion = "36.0.0"

    defaultConfig {
        applicationId = "com.narzalcaide.pera"
        minSdk = 26
        targetSdk = 36
        versionCode = 3
        versionName = "0.3.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            // A release build (not debuggable, since this shows money data) signed with this Mac's debug key.
            // Every version needs the same key, or Android refuses the update.
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    lint {
        abortOnError = true
        warningsAsErrors = false
    }
}

dependencies {
    implementation("androidx.activity:activity:1.11.0")
    implementation("androidx.core:core:1.17.0")
    implementation("androidx.credentials:credentials:1.6.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.6.0") // Android 13 and older
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")
    implementation("com.google.android.gms:play-services-auth:21.1.1") // Connect Gmail (AuthorizationClient)
    constraints {
        implementation("androidx.fragment:fragment:1.8.9") // Play services asks for a version too old for the file pickers
    }
    implementation("androidx.webkit:webkit:1.14.0")
}
