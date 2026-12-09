plugins { java }
repositories { maven("https://maven-central.storage-download.googleapis.com/maven2"); mavenCentral() }
val r by configurations.creating { extendsFrom(configurations["runtimeClasspath"]) }
dependencies {
  implementation("org.robolectric:robolectric:4.14.1") {
    exclude(group = "androidx.test")
    exclude(group = "androidx.test.espresso")
  }
  implementation("junit:junit:4.13.2")
}
tasks.register<Copy>("grab") { from(configurations["runtimeClasspath"]); into("libs") }
