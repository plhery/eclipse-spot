import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
}

android {
    namespace = "com.plhery.eclipsespot"
    compileSdk = 37
    defaultConfig {
        applicationId = "com.plhery.eclipsespot"
        minSdk = 31
        // 36, not 37: from 37 on, Google wants the location button, with a tap at every start. On the day nobody should have to think of that.
        targetSdk = 36
        versionCode = 1
        versionName = "1.0"
    }
    // The key stays outside the code: -Peclipse.uploadKey=<a file with storeFile, keyAlias and passwordFile>. Without it, unsigned.
    val key = providers.gradleProperty("eclipse.uploadKey").orNull?.let { path -> Properties().apply { file(path).inputStream().use(::load) } }
    if (key != null) signingConfigs.create("upload") {
        storeFile = file(key.getProperty("storeFile"))
        keyAlias = key.getProperty("keyAlias")
        storePassword = file(key.getProperty("passwordFile")).readText().trim()
        keyPassword = storePassword
    }
    buildTypes {
        release {
            signingConfig = signingConfigs.findByName("upload")
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
        }
    }
    // The site's pages, its words, its font and the signs: node android/pack.ts writes them.
    sourceSets.getByName("main") {
        assets.directories += "packed/assets"
        res.directories += "packed/res"
    }
    // Whoever changes the language without a signal has them all: the store would send only the phone's own.
    bundle.language.enableSplit = false
    // The phone's settings offer the app's languages.
    androidResources.generateLocaleConfig = true
    buildFeatures.compose = true
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_21
        targetCompatibility = JavaVersion.VERSION_21
    }
    testOptions.unitTests {
        isIncludeAndroidResources = true
        all {
            it.jvmArgs("--add-exports=java.base/jdk.internal.access=ALL-UNNAMED", "--add-opens=java.base/java.io=ALL-UNNAMED")
        }
    }
}

androidComponents.onVariants(androidComponents.selector().withBuildType("release")) { release ->
    val target = release.targetSdk.apiLevel
    check(target == 36) { "The store gets the app built for Android 16 (36), not for $target: the reason is beside targetSdk" }
}

dependencies {
    implementation(project(":times"))
    implementation(libs.coroutines.android)
    implementation(libs.core.ktx)
    implementation(libs.activity.compose)
    implementation(libs.webkit)
    implementation(libs.camera.camera2)
    implementation(libs.camera.compose)
    implementation(libs.camera.lifecycle)
    implementation(platform(libs.compose.bom))
    implementation(libs.compose.ui)
    implementation(libs.compose.foundation)
    implementation(libs.compose.material3)
    testImplementation(libs.junit)
    testImplementation(libs.robolectric)
    testImplementation(libs.androidx.test.core)
}

check(file("packed/assets/coming.json").exists()) { "First: node android/pack.ts" }
