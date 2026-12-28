plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Wax's version lives only in Cargo.toml
val waxVersion = Regex("(?m)^version = \"(.+?)\"").find(rootDir.resolveSibling("Cargo.toml").readText())!!.groupValues[1]

android {
    namespace = "app.wax"
    compileSdk = 36
    defaultConfig {
        applicationId = "app.wax.phone"
        minSdk = 26
        targetSdk = 35
        versionName = waxVersion
        versionCode = waxVersion.split(".").fold(0) { n, p -> n * 100 + p.toInt() }
    }
    buildTypes {
        release {
            isMinifyEnabled = true
            // ./gradlew assembleRelease -Pinspect: lets chrome://inspect see the page
            isDebuggable = project.hasProperty("inspect")
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            // Installed by hand from the computer; publishing it needs a key of its own
            signingConfig = signingConfigs.getByName("debug")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.media3:media3-exoplayer:1.8.0")
    implementation("androidx.media3:media3-session:1.8.0")
    implementation("com.journeyapps:zxing-android-embedded:4.3.0")   // reads the QR code, on the phone itself
    testImplementation("junit:junit:4.13.2")
}
